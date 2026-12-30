window.SHIN_DATA = (function () {
  const version = "v0.7.0";
  const storageKey = "shinDog_v1_save";

  const ELEMENTS = {
    fire:    { id: "fire",    name: "火", ico: "🔥", color: "#ff724c", beats: "ice" },
    ice:     { id: "ice",     name: "冰", ico: "❄️", color: "#68e1ff", beats: "wind" },
    wind:    { id: "wind",    name: "風", ico: "🌪️", color: "#5beea8", beats: "earth" },
    earth:   { id: "earth",   name: "岩", ico: "🪨", color: "#ebb95c", beats: "thunder" },
    thunder: { id: "thunder", name: "雷", ico: "⚡", color: "#c48aff", beats: "fire" },
    light:   { id: "light",   name: "仁", ico: "✨", color: "#ffe985", beats: null }
  };
  const ELEM_CYCLE = ["fire", "ice", "wind", "earth", "thunder"];

  // v0.7.0：五大元素固有普攻特效（清楚、直覺、無需硬背相鄰合成表）
  const ELEM_INNATAS = {
    fire:    { id: "fire",    name: "灼燒餘燼", ico: "🔥", short: "3s疊加灼燒", desc: "普攻附加 3 秒灼燒 DoT（最多疊 3 層），持續融化高血敵軍" },
    ice:     { id: "ice",     name: "寒霜碎冰", ico: "❄️", short: "緩速+4層碎冰", desc: "普攻附帶 2.5 秒 -18% 緩速；疊滿 4 層寒霜引爆【碎冰真傷】並清空" },
    wind:    { id: "wind",    name: "順風連擊", ico: "🌪️", short: "越打越快+20%", desc: "每次普攻疊加順風（最多 5 層，攻速最高 +20%），脫戰 3 秒衰減" },
    earth:   { id: "earth",   name: "震甲破防", ico: "🪨", short: "雙防-12% 3s", desc: "普攻震裂敵軍 12% 物防與魔防持續 3 秒（全隊共享破防增傷）" },
    thunder: { id: "thunder", name: "連鎖感電", ico: "⚡", short: "28%鏈電+2魔", desc: "28% 機率彈跳感電至周圍 1 敵（45% 傷）並額外回復自身 +2 魔氣" },
    light:   { id: "light",   name: "仁德聖光", ico: "✨", short: "全圖光環支援", desc: "仁王專屬聖光：不直接普攻，常駐全圖攻擊光環並定時派出無敵後勤犬" }
  };

  // v0.7.0：七大職業獨門戰鬥機制
  const CLASS_SIGNATURES = {
    "群攻": { name: "橫掃旋風", ico: "🌀", short: "每4擊60%範圍橫掃", desc: "每第 4 次普攻發動大範圍橫掃，對目標周圍敵軍造成 60% 額外範圍傷害" },
    "碎盾": { name: "破盾震爆", ico: "💥", short: "碎盾18%真傷+0.8s暈", desc: "對水藍能量盾 2.35× 傷；擊碎護盾瞬間引發震爆，周圍承受 18% 真傷並暈眩 0.8 秒" },
    "破甲": { name: "殘血斬殺", ico: "🩸", short: "無視物防+殘血+35%", desc: "100% 無視高物防重甲，且對血量低於 30% 的目標額外觸發 +35% 斬殺增傷" },
    "對空": { name: "鷹眼賞金", ico: "🦅", short: "擊落飛怪💰+4+易傷", desc: "遠距 1.55×＋對空 1.75×；擊落飛怪掉落 💰+4 賞金，普攻標記目標易傷 +15%" },
    "控場": { name: "鎮壓易傷", ico: "⛓️", short: "暈眩目標全隊+20%傷", desc: "高機率震暈敵軍；處於暈眩或定身狀態的敵軍，承受全隊所有傷害額外 +20%" },
    "法師": { name: "元素共鳴", ico: "✨", short: "無視物防+元素效+40%", desc: "專破高物防重甲，且自身觸發的「五大元素固有特效」威力與持續時間強化 +40%" },
    "輔助": { name: "仁王後勤", ico: "👑", short: "全圖光環+無敵後勤", desc: "站高台提供全圖攻擊／暴擊光環並派出無敵後勤犬（不佔前線輸出，結算獨立統計）" }
  };

  function getElemMult(atkElem, defElem) {
    const a = ELEMENTS[atkElem], d = ELEMENTS[defElem];
    if (!a || !d) return { mult: 1.0, state: "normal" };
    if (a.beats === d.id) return { mult: 1.50, state: "strong" };
    if (d.beats === a.id) return { mult: 0.58, state: "weak" };
    return { mult: 1.0, state: "normal" };
  }

  function elemBadgeHtml(elemId, extraText) {
    const e = ELEMENTS[elemId] || ELEMENTS.wind;
    return `<span class="elemBadge el-${e.id}">${e.ico}${e.name}${extraText || ""}</span>`;
  }

  // v0.7.0 減法設計：移除 10 種相鄰異屬合成（保留空殼以維持舊存檔與外部介面相容），將戰術重心回歸「五行固有 × 七職業 × 戰鼓祭壇 × 三國大羈絆」
  const ELEM_COMBOS = {};
  function getElemCombo() { return null; }

  // 不限形狀群體羈絆（凡成員聚在附近 2 格連通範圍內即觸發，涵蓋 30 位三國名將！）
  const GROUP_BONDS = [
    // ===== 蜀漢 (3組，覆蓋全10位) =====
    {
      id: "five_tigers", name: "五虎上將", ico: "🐯", css: "tiger",
      members: ["guanyu", "zhangfei", "zhaoyun", "machao", "huangzhong"],
      tiers: [
        { need: 3, label: "三虎聚義", dmg: 0.14, spd: 0.08, crit: 0.05 },
        { need: 4, label: "四虎威震", dmg: 0.24, spd: 0.14, crit: 0.10 },
        { need: 5, label: "五虎齊全!", dmg: 0.36, spd: 0.20, crit: 0.15 }
      ],
      desc: "關羽/張飛/趙雲/馬超/黃忠放附近(3/4/5虎)大幅增傷暴擊"
    },
    {
      id: "peach_oath", name: "桃園三結義", ico: "🍑", css: "",
      members: ["liubei", "guanyu", "zhangfei"],
      tiers: [{ need: 3, label: "桃園結義", dmg: 0.16, spd: 0.16, rageAdd: 4 }],
      desc: "劉備＋關羽＋張飛放附近：攻速+16%、傷害+16%、加速蓄魔"
    },
    {
      id: "dragon_phoenix", name: "臥龍北伐", ico: "🐉", css: "combo",
      members: ["zhuge", "pangtong", "jiangwei", "weiyan"],
      tiers: [
        { need: 2, label: "臥龍鳳雛", dmg: 0.18, mpen: 0.22 },
        { need: 3, label: "蜀漢天算", dmg: 0.30, mpen: 0.32, spd: 0.12 }
      ],
      desc: "諸葛亮/龐統/姜維/魏延放附近：法師穿透與破陣連鎖大增"
    },

    // ===== 曹魏 (3組，覆蓋全10位，五子鐵壁完全對標五虎上將！) =====
    {
      id: "wei_five_elites", name: "五子鐵壁", ico: "🐺", css: "tiger",
      members: ["zhangliao", "zhanghe", "xuhuang", "xiahoudun", "caoren"],
      tiers: [
        { need: 3, label: "三將衝陣", dmg: 0.14, spd: 0.08, crit: 0.05 },
        { need: 4, label: "四將鐵壁", dmg: 0.24, spd: 0.14, crit: 0.10 },
        { need: 5, label: "五子無雙!", dmg: 0.36, spd: 0.20, crit: 0.15 }
      ],
      desc: "張遼/張郃/徐晃/夏侯惇/曹仁放附近(3/4/5將)對標五虎全面爆發"
    },
    {
      id: "wei_guards", name: "魏國虎衛", ico: "🛡️", css: "",
      members: ["caocao", "dianwei", "xuchu", "caoren"],
      tiers: [
        { need: 2, label: "虎衛雙煞", dmg: 0.14, spd: 0.10 },
        { need: 3, label: "曹魏虎衛", dmg: 0.24, spd: 0.16, crit: 0.08, rageAdd: 4 }
      ],
      desc: "曹操/典韋/許褚/曹仁放附近：重甲防線攻速、暴擊與蓄魔大增"
    },
    {
      id: "wei_geniuses", name: "魏國鬼才", ico: "❄️", css: "combo",
      members: ["caocao", "simayi", "guojia"],
      tiers: [
        { need: 2, label: "冰謀鬼才", dmg: 0.18, mpen: 0.22 },
        { need: 3, label: "塚虎奇謀", dmg: 0.30, mpen: 0.34, crit: 0.10 }
      ],
      desc: "曹操/司馬懿/郭嘉放附近：冰系法術穿透與暴擊大幅提升"
    },

    // ===== 東吳 (3組，覆蓋全10位，江東虎臣完全對標五虎上將！) =====
    {
      id: "wu_five_tigers", name: "江東虎臣", ico: "🌊", css: "tiger",
      members: ["ganning", "taishici", "sunshangxiang", "huanggai", "zhoutai"],
      tiers: [
        { need: 3, label: "江東三虎", dmg: 0.14, spd: 0.08, crit: 0.05 },
        { need: 4, label: "江東四傑", dmg: 0.24, spd: 0.14, crit: 0.10 },
        { need: 5, label: "虎臣齊聚!", dmg: 0.36, spd: 0.20, crit: 0.15 }
      ],
      desc: "甘寧/太史慈/孫尚香/黃蓋/周泰放附近(3/4/5將)對標五虎全面爆發"
    },
    {
      id: "wu_admirals", name: "東吳都督", ico: "🔥", css: "combo",
      members: ["zhouyu", "luxun", "lumeng"],
      tiers: [
        { need: 2, label: "江東都督", dmg: 0.18, mpen: 0.22 },
        { need: 3, label: "三代都督", dmg: 0.30, mpen: 0.32, spd: 0.12 }
      ],
      desc: "周瑜/陸遜/呂蒙放附近：赤壁業火與破防連鎖增傷"
    },
    {
      id: "wu_court", name: "江東盟約", ico: "👑", css: "",
      members: ["sunquan", "daqiao", "huanggai", "zhoutai"],
      tiers: [
        { need: 2, label: "江東商盟", dmg: 0.14, goldBonus: 0.08 },
        { need: 3, label: "江東盟約", dmg: 0.24, goldBonus: 0.12, spd: 0.12, rageAdd: 4 }
      ],
      desc: "孫權/大喬/黃蓋/周泰放附近：擊殺銅錢+12%、攻速與蓄魔提升"
    },

    // ===== 天下客卿共用 (4位，三國皆可觸發) =====
    {
      id: "lu_diao", name: "英雄美人・鬼神", ico: "👹", css: "tiger",
      members: ["lubu", "diaochan", "demon_guanyu", "huatuo"],
      tiers: [
        { need: 2, label: "傾城無雙", dmg: 0.20, crit: 0.12, rageAdd: 5 },
        { need: 3, label: "群雄鬼神", dmg: 0.32, crit: 0.18, rageAdd: 8 }
      ],
      desc: "呂布/貂蟬/魔關羽/華佗放附近：極速蓄魔＋毀天滅地爆發"
    }
  ];

  function makeTree(tagA, tagB, role) {
    let u1Node = { id: "u1", tier: 4, ico: "🎯", shortFx: "目標+1 · 攻+1", x: 26, y: 89, req: ["b1", "b2"], reqAny: true, cost: 65, name: "宗師極意", desc: "每次普攻額外鎖定 +1 個目標，並永久提高基礎攻擊 +1", fx: { targets: 1, flatAtk: 1 } };
    if (role === "對空") {
      u1Node = { id: "u1", tier: 4, ico: "🦅", shortFx: "暴傷+30% · 攻+12%", x: 26, y: 89, req: ["b1", "b2"], reqAny: true, cost: 65, name: "百步穿雲", desc: "遠距狙擊極致化：暴擊傷害 +30%，總攻擊力 +12%", fx: { critDmg: 0.30, atkPct: 0.12 } };
    } else if (role === "破甲") {
      u1Node = { id: "u1", tier: 4, ico: "🪓", shortFx: "打王+28% · 攻+12%", x: 26, y: 89, req: ["b1", "b2"], reqAny: true, cost: 65, name: "裂甲無雙", desc: "專斬重甲頭目：對精英與章節魔王傷害 +28%，總攻擊 +12%", fx: { bossBonus: 0.28, atkPct: 0.12 } };
    } else if (role === "碎盾") {
      u1Node = { id: "u1", tier: 4, ico: "💎", shortFx: "碎盾+35% · 速+12%", x: 26, y: 89, req: ["b1", "b2"], reqAny: true, cost: 65, name: "碎盾連環", desc: "專破水藍護盾：對能量護盾傷害額外 +35%，攻速 +12%", fx: { shieldBonus: 0.35, spd: 0.12 } };
    }
    return [
      { id: "root", tier: 1, ico: "⚔️", shortFx: "基礎攻+1",      x: 50, y: 14, req: [],     cost: 18, name: "本命覺醒",      desc: "永久提升此武將基礎攻擊力 +1（同步吃滿升等與裝備百分比放大）", fx: { flatAtk: 1 } },
      { id: "b",    tier: 2, ico: "⚡", shortFx: "攻速+14%",       x: 26, y: 38, req: ["root"], cost: 28, name: tagA + "進階", desc: "武技流派（左線）：攻擊速度永久 +14%，普攻與蓄魔更流暢", fx: { spd: 0.14 } },
      { id: "c",    tier: 2, ico: "💥", shortFx: "暴擊+8%",        x: 74, y: 38, req: ["root"], cost: 28, name: tagB + "強化", desc: "爆發流派（右線）：暴擊率永久 +8%，大幅提高致命一擊頻率", fx: { crit: 0.08 } },
      { id: "b1",   tier: 3, ico: "🌪️", shortFx: "攻速+16%",       x: 15, y: 65, req: ["b"],  cost: 40, name: "迅影連擊",      desc: "攻擊速度再 +16%（搭配戰鼓與光環可達極限連斬）", fx: { spd: 0.16 } },
      { id: "b2",   tier: 3, ico: "🐕", shortFx: "犬兵+4秒",       x: 38, y: 65, req: ["b"],  cost: 40, name: "帶兵協同",      desc: "由護國兵營派出的專屬路面犬兵作戰壽命延長 +4 秒", fx: { solLife: 4 } },
      { id: "c1",   tier: 3, ico: "🌈", shortFx: "剋屬+20%",       x: 62, y: 65, req: ["c"],  cost: 40, name: "剋屬精通",      desc: "攻擊五行被剋敵軍時，元素剋制傷害額外 +20%", fx: { elemBonus: 0.20 } },
      { id: "c2",   tier: 3, ico: "🔥", shortFx: "魔化傷+25%",     x: 85, y: 65, req: ["c"],  cost: 40, name: "魔氣湧動",      desc: "開啟 🩸 魔化覺醒期間，造成的總傷害額外 +25%", fx: { demonDmg: 0.25 } },
      u1Node,
      { id: "u2",   tier: 4, ico: "👹", shortFx: "魔化傷+35%",     x: 74, y: 89, req: ["c1", "c2"], reqAny: true, cost: 65, name: "修羅魔尊", desc: "終極魔化奧義：開啟 🩸 魔化覺醒期間，傷害再額外暴增 +35%", fx: { demonDmg: 0.35 } }
    ];
  }

  function makeSupportTree(tagA, tagB) {
    return [
      { id: "root", tier: 1, ico: "👑", shortFx: "光環+3%攻",     x: 50, y: 14, req: [],     cost: 18, name: "仁德號召",      desc: "上陣時提供給全圖友軍的攻擊光環永久 +3%", fx: { auraPct: 0.03 } },
      { id: "b",    tier: 2, ico: "🚩", shortFx: "派兵CD-14%",     x: 26, y: 38, req: ["root"], cost: 28, name: tagA + "提速", desc: "後勤流派（左線）：後勤犬自動出車冷卻縮短 14%", fx: { solCdPct: 0.14 } },
      { id: "c",    tier: 2, ico: "✨", shortFx: "光環+4%攻",     x: 74, y: 38, req: ["root"], cost: 28, name: tagB + "督戰", desc: "光環流派（右線）：全圖友軍攻擊光環再 +4%", fx: { auraPct: 0.04 } },
      { id: "b1",   tier: 3, ico: "💨", shortFx: "後勤速+20%",     x: 15, y: 65, req: ["b"],  cost: 40, name: "疾行押運",      desc: "後勤犬沿路奔跑支援移速 +20%，更快抵達終點回血／發錢", fx: { solSpd: 0.20 } },
      { id: "b2",   tier: 3, ico: "⏱️", shortFx: "激勵+2秒",       x: 38, y: 65, req: ["b"],  cost: 40, name: "長效激勵",      desc: "後勤犬賦予友軍的攻速／暴擊／暴傷激勵狀態延長 +2 秒", fx: { buffDur: 2.0 } },
      { id: "c1",   tier: 3, ico: "⚔️", shortFx: "光環+5%攻",     x: 62, y: 65, req: ["c"],  cost: 40, name: "精銳統御",      desc: "全圖友軍攻擊光環再強化 +5%", fx: { auraPct: 0.05 } },
      { id: "c2",   tier: 3, ico: "💥", shortFx: "光環+4%暴",     x: 85, y: 65, req: ["c"],  cost: 40, name: "暴擊鼓舞",      desc: "全圖友軍額外獲得 +4% 常駐暴擊率光環", fx: { auraCrit: 0.04 } },
      { id: "u1",   tier: 4, ico: "🏅", shortFx: "CD-18%·光環+4%", x: 26, y: 89, req: ["b1", "b2"], reqAny: true, cost: 65, name: "金牌後勤", desc: "終極後勤奧義：後勤出車冷卻再 -18%，且全隊攻擊光環 +4%", fx: { solCdPct: 0.18, auraPct: 0.04 } },
      { id: "u2",   tier: 4, ico: "🌟", shortFx: "光環+8%攻/+4%暴",x: 74, y: 89, req: ["c1", "c2"], reqAny: true, cost: 65, name: "仁王降世", desc: "終極統御奧義：全圖友軍攻擊光環 +8%、暴擊光環 +4%", fx: { auraPct: 0.08, auraCrit: 0.04 } }
    ];
  }

  const LIFE_SKILLS = {
    smith:   { name: "打鐵鍛造", building: "forge",    tiers: ["打鐵學徒", "熟練鐵匠", "鑄兵大師", "神匠", "傳說鍛神"], bonusText: "提高史詩／傳說裝備鍛造率與隨機副詞條上限" },
    scholar: { name: "兵法研習", building: "academy",  tiers: ["書院書生", "奇策謀士", "定國國士", "臥龍宗師", "天算聖賢"], bonusText: "降低武將升等與天賦研習鮮肉消耗（最高 -25%）" },
    cook:    { name: "炭火廚藝", building: "bbq",      tiers: ["切菜小犬", "夜市烤串王", "御膳名廚", "中華食神", "和牛之神"], bonusText: "提升烤肉產量與動態剋屬便當威力" },
    drill:   { name: "軍營帶兵", building: "barracks", tiers: ["新兵什長", "鐵血教頭", "三軍統帥", "虎威大將", "犬國戰神"], bonusText: "解鎖並強化出征路面犬兵戰力與上班時間" },
    govern:  { name: "內政統御", building: "hall",     tiers: ["犬村里長", "一郡太守", "仁德丞相", "開國仁王", "千古犬帝"], bonusText: "解鎖 32×32 封地拓荒與全村建築產量加成" }
  };

  const EQUIP_SLOTS = {
    weapon:  { id: "weapon",  name: "武器", ico: "🗡️" },
    armor:   { id: "armor",   name: "護甲", ico: "🛡️" },
    mount:   { id: "mount",   name: "坐騎", ico: "🐎" },
    trinket: { id: "trinket", name: "搞笑飾品", ico: "🦴" }
  };

  // starter: true 為開局預設已擁有製作圖；其餘須在關卡里程碑/大王打到製作圖才會開放鍛造！
  const EQUIP_TEMPLATES = [
    // 武器（10件全水墨真圖）
    { id: "wpn_wood_stick", name: "啃一半木棍",     slot: "weapon",  ico: "🪵", img: "assets/items/eq_wpn_stick.png",     rarity: "common", starter: true,  dropHint: "初始圖紙", fixed: { atk: 1 }, prefRoles: ["群攻","控場"], desc: "剛進村撿到的入門兵器" },
    { id: "wpn_iron_dao",   name: "玄鐵斬馬刀",     slot: "weapon",  ico: "🗡️", img: "assets/items/eq_wpn_iron_dao.png",  rarity: "common", starter: false, dropHint: "第1章 W5+", fixed: { atk: 2 }, prefRoles: ["群攻","破甲"], desc: "鍛造坊制式兵刃，紮實耐砍" },
    { id: "wpn_crossbow",   name: "諸葛連發勁弩",   slot: "weapon",  ico: "🏹", img: "assets/items/eq_wpn_crossbow.png",  rarity: "rare",   starter: false, dropHint: "第1章 W5+", fixed: { atk: 3, spd: 0.10 }, prefRoles: ["對空","碎盾"], desc: "精工連發勁弩，遠距射手最愛" },
    { id: "wpn_silver_sp",  name: "龍膽亮銀槍",     slot: "weapon",  ico: "🔱", img: "assets/items/eq_wpn_silver_sp.png", rarity: "rare",   starter: false, dropHint: "第1章 W10+", fixed: { atk: 3, shieldBonus: 0.25 }, prefRoles: ["碎盾"], prefElem: "thunder", desc: "專捅水藍護盾，破盾爽感滿分" },
    { id: "wpn_frost_sp",   name: "霜狼寒鐵槍",     slot: "weapon",  ico: "❄️", img: "assets/items/eq_wpn_frost_sp.png",  rarity: "rare",   starter: false, dropHint: "第1章 W10+", fixed: { atk: 3, bossBonus: 0.22 }, prefRoles: ["破甲"], prefElem: "ice", desc: "西涼寒鐵所鑄，專克重甲頭目" },
    { id: "wpn_bagua_fan",  name: "臥龍七星羽扇",   slot: "weapon",  ico: "🪭", img: "assets/items/eq_wpn_bagua_fan.png", rarity: "epic",   starter: false, dropHint: "第1章 W15+", fixed: { atk: 4, elemBonus: 0.24 }, prefRoles: ["法師","群攻"], prefElem: "thunder", desc: "法術增幅，羽扇輕搖天雷滾滾" },
    { id: "wpn_flame_fan",  name: "赤壁業火扇",     slot: "weapon",  ico: "🔥", img: "assets/items/eq_wpn_flame_fan.png", rarity: "epic",   starter: false, dropHint: "第2章 W10+", fixed: { atk: 4, elemBonus: 0.26 }, prefRoles: ["群攻","法師"], prefElem: "fire", desc: "周瑜最愛，火燒連營專用" },
    { id: "wpn_sunbow",     name: "落日穿雲神弓",   slot: "weapon",  ico: "🎯", img: "assets/items/eq_wpn_sunbow.png",    rarity: "epic",   starter: false, dropHint: "第2章 W15+", fixed: { atk: 5, crit: 0.10 }, prefRoles: ["對空","破甲"], prefElem: "fire", desc: "金龍梢神弓，遠距穿雲一箭貫日" },
    { id: "wpn_guandao",    name: "青龍真焰偃月刀", slot: "weapon",  ico: "🐉", img: "assets/items/eq_wpn_guandao.png",   rarity: "legend", starter: false, dropHint: "第1章 W20王", fixed: { atk: 6, crit: 0.10 }, prefRoles: ["群攻"], prefElem: "wind", desc: "神匠極品！一刀青龍掃群敵" },
    { id: "wpn_halberd",    name: "方天無雙畫戟",   slot: "weapon",  ico: "👹", img: "assets/items/eq_wpn_halberd.png",   rarity: "legend", starter: false, dropHint: "第2章 W20王", fixed: { atk: 7, crit: 0.12 }, prefRoles: ["破甲"], prefElem: "fire", desc: "傳說鬼神兵器，貼地衝鋒無雙" },
    // 護甲（4件全水墨真圖）
    { id: "arm_collar",     name: "真皮鉚釘項圈",   slot: "armor",   ico: "📿", img: "assets/items/eq_arm_collar.png",    rarity: "common", starter: true,  dropHint: "初始圖紙", fixed: { spd: 0.06 }, prefRoles: ["碎盾","控場"], desc: "戴上去走路有風" },
    { id: "arm_cone",       name: "防舔恥辱頭套",   slot: "armor",   ico: "📡", img: "assets/items/eq_arm_cone.png",      rarity: "rare",   starter: false, dropHint: "第1章 W5+", fixed: { atk: 1, solLife: 3 }, prefRoles: ["控場","輔助"], isFunny: true, desc: "【搞笑】雖丟臉但超專心，小兵加班+3秒" },
    { id: "arm_frisbee",    name: "鈦合金飛盤盾",   slot: "armor",   ico: "🥏", img: "assets/items/eq_arm_frisbee.png",   rarity: "epic",   starter: false, dropHint: "第1章 W15+", fixed: { atk: 2, shieldBonus: 0.22 }, prefRoles: ["碎盾","群攻"], isFunny: true, desc: "【搞笑】平常拿來接，上戰場直接砸爆藍盾" },
    { id: "arm_dragonmail", name: "黃金鎖子龍鱗甲", slot: "armor",   ico: "🛡️", img: "assets/items/eq_arm_dragonmail.png",rarity: "legend", starter: false, dropHint: "第2章 W15+", fixed: { atk: 3, critDmg: 0.25 }, prefRoles: ["群攻","破甲"], desc: "傳說重甲，威壓全場" },
    // 坐騎（4件全水墨真圖）
    { id: "mnt_corgi_cart", name: "防滑小滑板車",   slot: "mount",   ico: "🛹", img: "assets/items/eq_mnt_scooter.png",   rarity: "common", starter: true,  dropHint: "初始圖紙", fixed: { spd: 0.08 }, prefRoles: ["碎盾","破甲"], isFunny: true, desc: "【搞笑】短腿福音，攻速手感立刻變輕快" },
    { id: "mnt_roomba",     name: "暴走掃地機器人", slot: "mount",   ico: "🤖", img: "assets/items/eq_mnt_roomba.png",    rarity: "rare",   starter: false, dropHint: "第1章 W10+", fixed: { spd: 0.14, atk: 1 }, prefRoles: ["群攻","法師"], isFunny: true, desc: "【搞笑】踩著轉圈清怪，柯基呂布唯一天敵" },
    { id: "mnt_rockhorse",  name: "赤兔搖搖木馬",   slot: "mount",   ico: "🎠", img: "assets/items/eq_mnt_rockhorse.png", rarity: "epic",   starter: false, dropHint: "第2章 W10+", fixed: { spd: 0.16, crit: 0.08 }, prefRoles: ["破甲","碎盾"], isFunny: true, desc: "【搞笑】別笑，搖起來照樣日行千里" },
    { id: "mnt_chitu",      name: "烈焰神駒・赤兔", slot: "mount",   ico: "🐎", img: "assets/items/eq_mnt_chitu.png",     rarity: "legend", starter: false, dropHint: "第2章 W20王", fixed: { spd: 0.22, atk: 2, crit: 0.08 }, prefRoles: ["群攻","破甲"], prefElem: "fire", desc: "人中呂布、馬中赤兔，頂級戰騎" },
    // 搞笑飾品（6件全水墨真圖）
    { id: "trk_chicken",    name: "尖叫橡膠雞",     slot: "trinket", ico: "🐔", img: "assets/items/eq_trk_chicken.png",   rarity: "common", starter: true,  dropHint: "初始圖紙", fixed: { crit: 0.06 }, prefRoles: ["控場","群攻"], isFunny: true, desc: "【搞笑】每次暴擊都在敵人耳邊慘叫" },
    { id: "trk_bone",       name: "超大潔牙骨",     slot: "trinket", ico: "🦴", img: "assets/items/eq_trk_bone.png",      rarity: "common", starter: false, dropHint: "第1章 W5+", fixed: { atk: 1 }, prefRoles: ["控場","破甲"], isFunny: true, desc: "【搞笑】牙口好攻擊自然高" },
    { id: "trk_wagyu",      name: "A5和牛抱枕",     slot: "trinket", ico: "🥩", img: "assets/items/eq_trk_wagyu.png",     rarity: "rare",   starter: false, dropHint: "第1章 W10+", fixed: { atk: 1, elemBonus: 0.16 }, prefRoles: ["群攻","法師"], isFunny: true, desc: "【搞笑】抱著睡夢裡都在烤肉，元素增傷" },
    { id: "trk_leash",      name: "防爆衝金牽繩",   slot: "trinket", ico: "⛓️", img: "assets/items/eq_trk_leash.png",     rarity: "rare",   starter: false, dropHint: "第1章 W15+", fixed: { solLife: 4, spd: 0.06 }, prefRoles: ["輔助","控場"], isFunny: true, desc: "【搞笑】拉住哈士奇的聖物，小兵上班+4秒" },
    { id: "trk_dryer",      name: "超強寵物吹水機", slot: "trinket", ico: "💨", img: "assets/items/eq_trk_dryer.png",     rarity: "epic",   starter: false, dropHint: "第2章 W15+", fixed: { spd: 0.14, elemBonus: 0.18 }, prefRoles: ["法師","群攻"], prefElem: "wind", isFunny: true, desc: "【搞笑】吹澎捲毛兼吹飛敵軍" },
    { id: "trk_jadeseal",   name: "傳國玉璽肉印",   slot: "trinket", ico: "💮", img: "assets/items/eq_trk_jadeseal.png",  rarity: "legend", starter: false, dropHint: "第1章 W20王", fixed: { atk: 2, crit: 0.10, critDmg: 0.20 }, prefRoles: ["輔助","法師","群攻"], desc: "蓋下去全軍士氣大振的傳國至寶" }
  ];

  const AFFIX_POOL = [
    { key: "atk",         label: "攻擊",   fmt: v => `+${v}`,                     min: 1, max: 2, isInt: true },
    { key: "atkPct",      label: "攻幅",   fmt: v => `+${Math.round(v*100)}%`,    min: 0.06, max: 0.15 },
    { key: "spd",         label: "攻速",   fmt: v => `+${Math.round(v*100)}%`,    min: 0.05, max: 0.16 },
    { key: "crit",        label: "暴擊",   fmt: v => `+${Math.round(v*100)}%`,    min: 0.04, max: 0.12 },
    { key: "critDmg",     label: "暴傷",   fmt: v => `+${Math.round(v*100)}%`,    min: 0.12, max: 0.30 },
    { key: "elemBonus",   label: "剋屬傷", fmt: v => `+${Math.round(v*100)}%`,    min: 0.10, max: 0.25 },
    { key: "shieldBonus", label: "碎盾傷", fmt: v => `+${Math.round(v*100)}%`,    min: 0.12, max: 0.30 },
    { key: "bossBonus",   label: "打王傷", fmt: v => `+${Math.round(v*100)}%`,    min: 0.12, max: 0.28 },
    { key: "solLife",     label: "犬兵時長", fmt: v => `+${v}秒`,                 min: 2, max: 5, isInt: true }
  ];


  const FACTIONS = {
    shu: { id: "shu", name: "蜀漢", seal: "蜀", color: "#2ab57b", leader: "guanyu", desc: "五虎暴力物理爆發・正面碾壓" },
    wei: { id: "wei", name: "曹魏", seal: "魏", color: "#4d78db", leader: "caocao", desc: "冰系深凍控場・破防高暴擊" },
    wu:  { id: "wu",  name: "東吳", seal: "吳", color: "#d95232", leader: "zhouyu", desc: "雙遠距狙擊・火岩連環反應與滾錢" }
  };

  const DIFFICULTIES = [
    { id: "novice",   name: "初入江湖", ico: "🌱", mul: 1.00, resMul: 1.00, goldMul: 1.00, dropMul: 1.00, maxRar: "rare",   bossPhase2: false, mythicCore: 0, desc: "標準血量 1.0×・穩產資源與基礎圖紙" },
    { id: "veteran",  name: "沙場老將", ico: "⚔️", mul: 1.45, resMul: 1.35, goldMul: 1.08, dropMul: 0.78, maxRar: "epic",   bossPhase2: false, mythicCore: 0, desc: "資源 1.35×・局內銅錢+8%・高階圖紙掉率提升" },
    { id: "warlord",  name: "無雙霸主", ico: "🔥", mul: 2.00, resMul: 1.75, goldMul: 1.15, dropMul: 0.58, maxRar: "legend", bossPhase2: false, mythicCore: 1, desc: "資源 1.75×・局內銅錢+15%・通關贈🔥神話火種×1" },
    { id: "inferno",  name: "煉獄魔潮", ico: "💀", mul: 2.75, resMul: 2.30, goldMul: 1.25, dropMul: 0.42, maxRar: "mythic", bossPhase2: true,  mythicCore: 2, desc: "魔王半血二階狂暴・資源 2.3×・通關必掉🔥神話火種×2" }
  ];

  const RARITY_META = {
    common: { name: "凡品", color: "#cfd6dc", mult: 1.00 },
    rare:   { name: "精良", color: "#5beea8", mult: 1.25 },
    epic:   { name: "名品", color: "#68c7ff", mult: 1.60 },
    legend: { name: "絕世", color: "#c48aff", mult: 2.10 },
    mythic: { name: "神話無雙", color: "#ffae33", mult: 2.70 }
  };

  const BIOMES = {
    bamboo: { id: "bamboo", name: "竹林青石", high: "assets/battle/tile_battle_highland.jpg", road: "assets/battle/tile_battle_road.jpg", weather: "leaf" },
    wall:   { id: "wall",   name: "虎牢城牆", high: "assets/battle/tile_battle_wall.jpg",     road: "assets/battle/tile_battle_road.jpg", weather: "dust" },
    snow:   { id: "snow",   name: "寒松雪原", high: "assets/battle/tile_battle_snow_high.jpg",road: "assets/battle/tile_battle_snow_road.jpg", weather: "snow" },
    autumn: { id: "autumn", name: "長坂秋林", high: "assets/battle/tile_battle_highland.jpg", road: "assets/battle/tile_battle_autumn_road.jpg", weather: "maple" },
    chibi:  { id: "chibi",  name: "赤壁水寨", high: "assets/battle/tile_battle_ship_deck.jpg",road: "assets/battle/tile_battle_bridge.jpg", weather: "ember" },
    demon:  { id: "demon",  name: "五丈魔域", high: "assets/battle/tile_battle_obsidian.jpg", road: "assets/battle/tile_battle_road.jpg", weather: "miasma" }
  };

  const RESOURCE_META = {
    wood:   { key: "wood",   name: "木材", ico: "🪵" },
    meat:   { key: "meat",   name: "生肉", ico: "🍖" },
    iron:   { key: "iron",   name: "鐵礦", ico: "🔩" },
    fur:    { key: "fur",    name: "獸皮", ico: "🐾" },
    snacks: { key: "snacks", name: "骨頭", ico: "🦴" }
  };

  const LAND_TIERS = [
    { lv: 0, plots: 6,  size: 12, min: 10, max: 22, costWood: 0,   label: "初期犬山寨（開放 6 處地基）" },
    { lv: 1, plots: 9,  size: 18, min: 7,  max: 25, costWood: 55,  label: "繁榮大鎮（開放 9 處地基）" },
    { lv: 2, plots: 12, size: 24, min: 4,  max: 28, costWood: 110, label: "無雙巨城（12 處山水地基全開）" }
  ];

  // 34 位三國知名犬武將豪華陣容（含完整五虎將＋蜀魏吳群雄名將！純資料驅動無人數上限，日後可再加至40~50+位）
  const heroes = [
    // ===== 蜀漢 (10：五虎將全齊＋劉備/諸葛亮/龐統/姜維/魏延) =====
    { id: "guanyu",       faction: "shu",     hasArt: true,  name: "關羽",   breed: "灰貴賓",   fullName: "灰貴賓・關羽",   role: "群攻", dmgType: "phys",    elem: "wind",    lifeSkill: "smith",   cost: 55,  atk: 5, cd: 1.04, crit: 0.16, critDmg: 1.65, rangeTier: 2, range: 2.05, targets: 3, color: "#2ab57b", favBuilding: "forge",    isSupport: false, soldier: "重盾犬",     rival: "lubu",     imgBattle: "assets/heroes/battle/shu/guanyu.png",     imgCasual: "assets/heroes/casual/guanyu_casual.png",     imgDemon: "assets/heroes/demon/guanyu_demon.png",     tree: makeTree("青龍疾風", "血月斬將", "群攻") },
    { id: "zhangfei",     faction: "shu",     hasArt: true,  name: "張飛",   breed: "柴犬",     fullName: "柴犬・張飛",     role: "控場", dmgType: "phys",    elem: "earth",   lifeSkill: "cook",    cost: 55,  atk: 3, cd: 1.00, crit: 0.12, critDmg: 1.55, rangeTier: 1, range: 1.88, targets: 3, stun: 0.30, color: "#d95232", favBuilding: "bbq",      isSupport: false, soldier: "重盾犬",     rival: "machao",   imgBattle: "assets/heroes/battle/shu/zhangfei.png",   imgCasual: "assets/heroes/casual/zhangfei_casual.png",   imgDemon: "assets/heroes/demon/zhangfei_demon.png",   tree: makeTree("長坂拒步", "狂柴裂地", "控場") },
    { id: "zhaoyun",      faction: "shu",     hasArt: true,  name: "趙雲",   breed: "黃金獵犬", fullName: "黃金獵犬・趙雲", role: "碎盾", dmgType: "phys",    elem: "thunder", lifeSkill: "drill",   cost: 52,  atk: 3, cd: 0.74, crit: 0.18, critDmg: 1.60, rangeTier: 2, range: 2.15, targets: 2, color: "#3d9be8", favBuilding: "barracks", isSupport: false, soldier: "長槍犬",     rival: "caocao",   imgBattle: "assets/heroes/battle/shu/zhaoyun.png",    imgCasual: "assets/heroes/casual/zhaoyun_casual.png",    imgDemon: "assets/heroes/demon/zhaoyun_demon.png",    tree: makeTree("七進連刺", "雷槍破盾", "碎盾") },
    { id: "machao",       faction: "shu",     hasArt: true,  name: "馬超",   breed: "哈士奇",   fullName: "哈士奇・馬超",   role: "破甲", dmgType: "phys",    elem: "ice",     lifeSkill: "drill",   cost: 60,  atk: 4, cd: 0.96, crit: 0.20, critDmg: 1.70, rangeTier: 2, range: 2.10, targets: 2, color: "#35bda1", favBuilding: "barracks", isSupport: false, soldier: "長槍犬",     rival: "zhangfei", imgBattle: "assets/heroes/battle/shu/machao.png",     imgCasual: "assets/heroes/casual/machao_casual.png",     imgDemon: "assets/heroes/demon/machao_demon.png",     tree: makeTree("霜狼寒槍", "拆家破甲", "破甲") },
    { id: "huangzhong",   faction: "shu",     hasArt: true,  name: "黃忠",   breed: "雪納瑞",   fullName: "雪納瑞・黃忠",   role: "對空", dmgType: "phys",    elem: "earth",   lifeSkill: "drill",   cost: 58,  atk: 4, cd: 0.98, crit: 0.24, critDmg: 1.80, rangeTier: 3, range: 3.10, targets: 2, isRangedPhys: true, color: "#c9972e", favBuilding: "barracks", isSupport: false, soldier: "弓箭犬", rival: "caocao", imgBattle: "assets/heroes/battle/shu/huangzhong.png", imgCasual: "assets/heroes/casual/huangzhong_casual.png", imgDemon: "assets/heroes/demon/huangzhong_demon.png", tree: makeTree("百步穿楊", "定軍煞箭", "對空") },
    { id: "zhuge",        faction: "shu",     hasArt: true,  name: "諸葛亮", breed: "邊牧",     fullName: "邊牧・諸葛亮",   role: "法師", dmgType: "magic",   elem: "thunder", lifeSkill: "scholar", cost: 65,  atk: 4, cd: 1.10, crit: 0.14, critDmg: 1.60, rangeTier: 3, range: 2.85, targets: 3, color: "#4e7bf2", favBuilding: "academy",  isSupport: false, soldier: "弓箭犬",     rival: "zhouyu",   imgBattle: "assets/heroes/battle/shu/zhuge.png",      imgCasual: "assets/heroes/casual/zhuge_casual.png",      imgDemon: "assets/heroes/demon/zhuge_demon.png",      tree: makeTree("八卦神算", "九天驚雷", "法師") },
    { id: "liubei",       faction: "shu",     hasArt: true,  name: "劉備",   breed: "薩摩耶",   fullName: "薩摩耶・劉備",   role: "輔助", dmgType: "support", elem: "light",   lifeSkill: "govern",  cost: 54,  atk: 0, cd: 4.00, crit: 0,    critDmg: 1.50, rangeTier: 0, range: 0,    targets: 0, color: "#e8ad38", favBuilding: "hall",     isSupport: true,  soldier: "便當醫療犬", rival: null,       imgBattle: "assets/heroes/battle/shu/liubei.png",     imgCasual: "assets/heroes/casual/liubei_casual.png",     imgDemon: "assets/heroes/demon/liubei_demon.png",     tree: makeSupportTree("仁德便當", "微笑債主") },
    { id: "pangtong",     faction: "shu",     hasArt: true,  name: "龐統",   breed: "法鬥",     fullName: "法鬥・龐統",     role: "法師", dmgType: "magic",   elem: "fire",    lifeSkill: "scholar", cost: 62,  atk: 3, cd: 1.06, crit: 0.16, critDmg: 1.65, rangeTier: 3, range: 2.75, targets: 3, color: "#c9532b", favBuilding: "academy",  isSupport: false, soldier: "弓箭犬",     rival: "caocao",   imgBattle: "assets/heroes/battle/shu/pangtong.png",   imgCasual: "assets/heroes/casual/pangtong_casual.png",   imgDemon: "assets/heroes/demon/pangtong_demon.png",   tree: makeTree("連環鐵索", "鳳雛烈焰", "法師") },
    { id: "jiangwei",     faction: "shu",     hasArt: true,  name: "姜維",   breed: "捷克狼犬", fullName: "狼犬・姜維",     role: "碎盾", dmgType: "phys",    elem: "ice",     lifeSkill: "scholar", cost: 58,  atk: 3, cd: 0.84, crit: 0.19, critDmg: 1.65, rangeTier: 2, range: 2.05, targets: 2, color: "#2d9c82", favBuilding: "barracks", isSupport: false, soldier: "長槍犬",     rival: "simayi",   imgBattle: "assets/heroes/battle/shu/jiangwei.png",   imgCasual: "assets/heroes/casual/jiangwei_casual.png",   imgDemon: "assets/heroes/demon/jiangwei_demon.png",   tree: makeTree("九伐中原", "麒麟破盾", "碎盾") },
    { id: "weiyan",       faction: "shu",     hasArt: true,  name: "魏延",   breed: "惡霸犬",   fullName: "惡霸犬・魏延",   role: "破甲", dmgType: "phys",    elem: "fire",    lifeSkill: "smith",   cost: 60,  atk: 5, cd: 1.08, crit: 0.26, critDmg: 1.85, rangeTier: 1, range: 1.85, targets: 2, color: "#a8362a", favBuilding: "forge",    isSupport: false, soldier: "重盾犬",     rival: "zhuge",    imgBattle: "assets/heroes/battle/shu/weiyan.png",     imgCasual: "assets/heroes/casual/weiyan_casual.png",     imgDemon: "assets/heroes/demon/weiyan_demon.png",     tree: makeTree("子午奇襲", "狂骨嗜血", "破甲") },

    // ===== 曹魏 (10：曹操/司馬懿/郭嘉/夏侯惇/張遼/典韋/許褚/張郃/曹仁/徐晃) =====
    { id: "caocao",       faction: "wei",     hasArt: true,  name: "曹操",   breed: "杜賓",     fullName: "杜賓・曹操",     role: "輔助", dmgType: "support", elem: "thunder", lifeSkill: "govern",  cost: 56,  atk: 0, cd: 4.20, crit: 0,    critDmg: 1.50, rangeTier: 0, range: 0,    targets: 0, color: "#4d78db", favBuilding: "hall",     isSupport: true,  soldier: "督戰搖旗犬", rival: "zhaoyun",  imgBattle: "assets/heroes/battle/wei/caocao.png",     imgCasual: "assets/heroes/casual/caocao_casual.png",     imgDemon: "assets/heroes/demon/caocao_demon.png",     tree: makeSupportTree("虎豹督戰", "奸雄暴掠") },
    { id: "simayi",       faction: "wei",     hasArt: true,  name: "司馬懿", breed: "阿富汗",   fullName: "阿富汗・司馬懿", role: "法師", dmgType: "magic",   elem: "ice",     lifeSkill: "scholar", cost: 66,  atk: 4, cd: 1.08, crit: 0.16, critDmg: 1.70, rangeTier: 3, range: 2.85, targets: 3, color: "#5e50a8", favBuilding: "academy",  isSupport: false, soldier: "弓箭犬",     rival: "zhuge",    imgBattle: "assets/heroes/battle/wei/simayi.png",     imgCasual: "assets/heroes/casual/simayi_casual.png",     imgDemon: "assets/heroes/demon/simayi_demon.png",     tree: makeTree("狼顧冰牢", "隱忍天罰", "法師") },
    { id: "guojia",       faction: "wei",     hasArt: true,  name: "郭嘉",   breed: "喜樂蒂",   fullName: "喜樂蒂・郭嘉",   role: "法師", dmgType: "magic",   elem: "ice",     lifeSkill: "scholar", cost: 60,  atk: 3, cd: 1.06, crit: 0.18, critDmg: 1.65, rangeTier: 3, range: 2.75, targets: 3, stun: 0.22, color: "#4e92c9", favBuilding: "academy",  isSupport: false, soldier: "弓箭犬",     rival: "zhouyu",   imgBattle: "assets/heroes/battle/wei/guojia.png",     imgCasual: "assets/heroes/casual/guojia_casual.png",     imgDemon: "assets/heroes/demon/guojia_demon.png",     tree: makeTree("十勝奇策", "遺計冰爆", "法師") },
    { id: "xiahoudun",    faction: "wei",     hasArt: true,  name: "夏侯惇", breed: "德牧",     fullName: "德牧・夏侯惇",   role: "破甲", dmgType: "phys",    elem: "fire",    lifeSkill: "drill",   cost: 62,  atk: 4, cd: 0.90, crit: 0.22, critDmg: 1.80, rangeTier: 2, range: 1.95, targets: 2, color: "#8c3737", favBuilding: "barracks", isSupport: false, soldier: "重盾犬",     rival: "guanyu",   imgBattle: "assets/heroes/battle/wei/xiahoudun.png",  imgCasual: "assets/heroes/casual/xiahoudun_casual.png",  imgDemon: "assets/heroes/demon/xiahoudun_demon.png",  tree: makeTree("拔矢啖睛", "剛烈斬甲", "破甲") },
    { id: "zhangliao",    faction: "wei",     hasArt: true,  name: "張遼",   breed: "秋田",     fullName: "秋田・張遼",     role: "碎盾", dmgType: "phys",    elem: "wind",    lifeSkill: "drill",   cost: 56,  atk: 3, cd: 0.76, crit: 0.18, critDmg: 1.65, rangeTier: 2, range: 1.95, targets: 2, color: "#3d8aa8", favBuilding: "barracks", isSupport: false, soldier: "長槍犬",     rival: "sunquan",  imgBattle: "assets/heroes/battle/wei/zhangliao.png",  imgCasual: "assets/heroes/casual/zhangliao_casual.png",  imgDemon: "assets/heroes/demon/zhangliao_demon.png",  tree: makeTree("逍遙突襲", "止啼破盾", "碎盾") },
    { id: "dianwei",      faction: "wei",     hasArt: true,  name: "典韋",   breed: "羅威納",   fullName: "羅威納・典韋",   role: "群攻", dmgType: "phys",    elem: "earth",   lifeSkill: "smith",   cost: 56,  atk: 5, cd: 1.06, crit: 0.16, critDmg: 1.65, rangeTier: 2, range: 1.95, targets: 3, color: "#7d5438", favBuilding: "forge",    isSupport: false, soldier: "重盾犬",     rival: "zhangfei", imgBattle: "assets/heroes/battle/wei/dianwei.png",    imgCasual: "assets/heroes/casual/dianwei_casual.png",    imgDemon: "assets/heroes/demon/dianwei_demon.png",    tree: makeTree("古之惡來", "雙戟橫掃", "群攻") },
    { id: "xuchu",        faction: "wei",     hasArt: true,  name: "許褚",   breed: "鬥牛犬",   fullName: "鬥牛犬・許褚",   role: "控場", dmgType: "phys",    elem: "earth",   lifeSkill: "cook",    cost: 56,  atk: 4, cd: 1.10, crit: 0.15, critDmg: 1.65, rangeTier: 1, range: 1.75, targets: 2, stun: 0.36, color: "#a86c43", favBuilding: "bbq",      isSupport: false, soldier: "重盾犬",     rival: "machao",   imgBattle: "assets/heroes/battle/wei/xuchu.png",      imgCasual: "assets/heroes/casual/xuchu_casual.png",      imgDemon: "assets/heroes/demon/xuchu_demon.png",      tree: makeTree("虎癡震地", "裸衣狂錘", "控場") },
    { id: "zhanghe",      faction: "wei",     hasArt: true,  name: "張郃",   breed: "惠比特",   fullName: "惠比特・張郃",   role: "對空", dmgType: "phys",    elem: "thunder", lifeSkill: "drill",   cost: 56,  atk: 4, cd: 0.98, crit: 0.22, critDmg: 1.75, rangeTier: 3, range: 2.95, targets: 2, isRangedPhys: true, color: "#6862b5", favBuilding: "barracks", isSupport: false, soldier: "弓箭犬", rival: "zhangfei", imgBattle: "assets/heroes/battle/wei/zhanghe.png", imgCasual: "assets/heroes/casual/zhanghe_casual.png", imgDemon: "assets/heroes/demon/zhanghe_demon.png", tree: makeTree("巧變穿雲", "電爪貫空", "對空") },

    { id: "caoren",       faction: "wei",     hasArt: true,  name: "曹仁",   breed: "聖伯納",   fullName: "聖伯納・曹仁",   role: "控場", dmgType: "phys",    elem: "earth",   lifeSkill: "govern",  cost: 58,  atk: 4, cd: 1.15, crit: 0.14, critDmg: 1.60, rangeTier: 2, range: 1.90, targets: 3, stun: 0.28, color: "#4d6fa3", favBuilding: "hall",     isSupport: false, soldier: "重盾犬",     rival: "zhouyu",   imgBattle: "assets/heroes/battle/wei/caoren.png",     imgCasual: "assets/heroes/casual/caoren_casual.png",     imgDemon: "assets/heroes/demon/caoren_demon.png",     tree: makeTree("八門金鎖", "鐵壁反震", "控場") },
    { id: "xuhuang",      faction: "wei",     hasArt: true,  name: "徐晃",   breed: "藏獒",     fullName: "藏獒・徐晃",     role: "破甲", dmgType: "phys",    elem: "wind",    lifeSkill: "smith",   cost: 60,  atk: 4, cd: 0.94, crit: 0.22, critDmg: 1.75, rangeTier: 2, range: 1.95, targets: 2, color: "#85523b", favBuilding: "forge",    isSupport: false, soldier: "重盾犬",     rival: "guanyu",   imgBattle: "assets/heroes/battle/wei/xuhuang.png",    imgCasual: "assets/heroes/casual/xuhuang_casual.png",    imgDemon: "assets/heroes/demon/xuhuang_demon.png",    tree: makeTree("長驅直入", "巨斧斷甲", "破甲") },

    // ===== 東吳 (10：孫權/周瑜/陸遜/呂蒙/甘寧/太史慈/孫尚香/大喬/黃蓋/周泰) =====
    { id: "sunquan",      faction: "wu",      hasArt: true,  name: "孫權",   breed: "鬆獅",     fullName: "鬆獅・孫權",     role: "輔助", dmgType: "support", elem: "fire",    lifeSkill: "govern",  cost: 56,  atk: 0, cd: 4.20, crit: 0,    critDmg: 1.50, rangeTier: 0, range: 0,    targets: 0, color: "#d65a24", favBuilding: "hall",     isSupport: true,  soldier: "運糧押鏢犬", rival: "caocao",   imgBattle: "assets/heroes/battle/wu/sunquan.png",     imgCasual: "assets/heroes/casual/sunquan_casual.png",    imgDemon: "assets/heroes/demon/sunquan_demon.png",    tree: makeSupportTree("江東商路", "火油奇計") },
    { id: "zhouyu",       faction: "wu",      hasArt: true,  name: "周瑜",   breed: "狐狸犬",   fullName: "狐狸犬・周瑜",   role: "法師", dmgType: "magic",   elem: "fire",    lifeSkill: "scholar", cost: 64,  atk: 4, cd: 1.15, crit: 0.18, critDmg: 1.65, rangeTier: 3, range: 2.80, targets: 3, color: "#eb5a2e", favBuilding: "academy",  isSupport: false, soldier: "弓箭犬",     rival: "zhuge",    imgBattle: "assets/heroes/battle/wu/zhouyu.png",      imgCasual: "assets/heroes/casual/zhouyu_casual.png",     imgDemon: "assets/heroes/demon/zhouyu_demon.png",     tree: makeTree("赤壁連營", "業火焚城", "法師") },
    { id: "luxun",        faction: "wu",      hasArt: true,  name: "陸遜",   breed: "可卡犬",   fullName: "可卡犬・陸遜",   role: "法師", dmgType: "magic",   elem: "fire",    lifeSkill: "scholar", cost: 63,  atk: 3, cd: 1.30, crit: 0.16, critDmg: 1.65, rangeTier: 3, range: 2.80, targets: 4, color: "#d44d2a", favBuilding: "academy",  isSupport: false, soldier: "弓箭犬",     rival: "liubei",   imgBattle: "assets/heroes/battle/wu/luxun.png",       imgCasual: "assets/heroes/casual/luxun_casual.png",      imgDemon: "assets/heroes/demon/luxun_demon.png",      tree: makeTree("火燒連營", "儒將焚天", "法師") },
    { id: "lumeng",       faction: "wu",      hasArt: true,  name: "呂蒙",   breed: "澳牧",     fullName: "澳牧・呂蒙",     role: "破甲", dmgType: "phys",    elem: "wind",    lifeSkill: "scholar", cost: 58,  atk: 4, cd: 1.04, crit: 0.20, critDmg: 1.72, rangeTier: 2, range: 1.95, targets: 2, color: "#2d8c7f", favBuilding: "barracks", isSupport: false, soldier: "長槍犬",     rival: "guanyu",   imgBattle: "assets/heroes/battle/wu/lumeng.png",      imgCasual: "assets/heroes/casual/lumeng_casual.png",     imgDemon: "assets/heroes/demon/lumeng_demon.png",     tree: makeTree("白衣渡江", "刮目破甲", "破甲") },
    { id: "ganning",      faction: "wu",      hasArt: true,  name: "甘寧",   breed: "比特犬",   fullName: "比特犬・甘寧",   role: "群攻", dmgType: "phys",    elem: "thunder", lifeSkill: "drill",   cost: 58,  atk: 4, cd: 1.08, crit: 0.22, critDmg: 1.70, rangeTier: 2, range: 1.95, targets: 3, color: "#7a42c4", favBuilding: "barracks", isSupport: false, soldier: "長槍犬",     rival: "zhangliao",imgBattle: "assets/heroes/battle/wu/ganning.png",     imgCasual: "assets/heroes/casual/ganning_casual.png",    imgDemon: "assets/heroes/demon/ganning_demon.png",    tree: makeTree("百騎劫營", "錦帆雷鎖", "群攻") },
    { id: "taishici",     faction: "wu",      hasArt: true,  name: "太史慈", breed: "拉布拉多", fullName: "拉布拉多・太史慈", role: "碎盾", dmgType: "phys",  elem: "ice",     lifeSkill: "drill",   cost: 58,  atk: 5, cd: 0.96, crit: 0.22, critDmg: 1.75, rangeTier: 3, range: 2.95, targets: 1, isRangedPhys: true, color: "#2f8fbd", favBuilding: "barracks", isSupport: false, soldier: "弓箭犬", rival: "sunquan", imgBattle: "assets/heroes/battle/wu/taishici.png", imgCasual: "assets/heroes/casual/taishici_casual.png", imgDemon: "assets/heroes/demon/taishici_demon.png", tree: makeTree("信義連珠", "寒箭碎盾", "碎盾") },
    { id: "sunshangxiang",faction: "wu",      hasArt: true,  name: "孫尚香", breed: "蝴蝶犬",   fullName: "蝴蝶犬・孫尚香", role: "對空", dmgType: "phys",    elem: "wind",    lifeSkill: "cook",    cost: 56,  atk: 3, cd: 0.94, crit: 0.24, critDmg: 1.75, rangeTier: 3, range: 3.00, targets: 2, isRangedPhys: true, color: "#d45388", favBuilding: "bbq",      isSupport: false, soldier: "弓箭犬", rival: "liubei",   imgBattle: "assets/heroes/battle/wu/sunshangxiang.png", imgCasual: "assets/heroes/casual/sunshangxiang_casual.png", imgDemon: "assets/heroes/demon/sunshangxiang_demon.png", tree: makeTree("弓腰飛矢", "梟姬絕射", "對空") },
    { id: "daqiao",       faction: "wu",      hasArt: true,  name: "大喬",   breed: "瑪爾濟斯", fullName: "瑪爾濟斯・大喬", role: "控場", dmgType: "magic",   elem: "ice",     lifeSkill: "cook",    cost: 54,  atk: 2.5, cd: 1.12, crit: 0.14, critDmg: 1.55, rangeTier: 3, range: 2.70, targets: 3, stun: 0.34, color: "#58b8d9", favBuilding: "bbq",      isSupport: false, soldier: "弓箭犬",     rival: "caocao",   imgBattle: "assets/heroes/battle/wu/daqiao.png",      imgCasual: "assets/heroes/casual/daqiao_casual.png",     imgDemon: "assets/heroes/demon/daqiao_demon.png",     tree: makeTree("國色冰舞", "流離定身", "控場") },

    { id: "huanggai",     faction: "wu",      hasArt: true,  name: "黃蓋",   breed: "拳師犬",   fullName: "拳師犬・黃蓋",   role: "碎盾", dmgType: "phys",    elem: "earth",   lifeSkill: "smith",   cost: 56,  atk: 4, cd: 1.04, crit: 0.18, critDmg: 1.65, rangeTier: 2, range: 1.90, targets: 2, color: "#9e442c", favBuilding: "forge",    isSupport: false, soldier: "重盾犬",     rival: "caocao",   imgBattle: "assets/heroes/battle/wu/huanggai.png",    imgCasual: "assets/heroes/casual/huanggai_casual.png",    imgDemon: "assets/heroes/demon/huanggai_demon.png",    tree: makeTree("苦肉火船", "鐵鞭碎盾", "碎盾") },
    { id: "zhoutai",      faction: "wu",      hasArt: true,  name: "周泰",   breed: "羅德西亞", fullName: "脊背犬・周泰",   role: "破甲", dmgType: "phys",    elem: "earth",   lifeSkill: "drill",   cost: 60,  atk: 4, cd: 1.00, crit: 0.22, critDmg: 1.75, rangeTier: 2, range: 1.95, targets: 2, color: "#8c3333", favBuilding: "barracks", isSupport: false, soldier: "長槍犬",     rival: "dianwei",  imgBattle: "assets/heroes/battle/wu/zhoutai.png",     imgCasual: "assets/heroes/casual/zhoutai_casual.png",     imgDemon: "assets/heroes/demon/zhoutai_demon.png",     tree: makeTree("浴血不屈", "殘敵處決", "破甲") },

    // ===== 群雄／鬼神客卿 (4：呂布/貂蟬/華佗/魔關羽) =====
    { id: "lubu",         faction: "neutral", hasArt: true,  name: "呂布",   breed: "柯基",     fullName: "柯基鬼神・呂布", role: "破甲", dmgType: "phys",    elem: "fire",    lifeSkill: "smith",   cost: 220, atk: 8, cd: 0.90, crit: 0.28, critDmg: 2.00, rangeTier: 2, range: 2.10, targets: 2, upCostMul: 1.45, lvAtkStep: 3, isBossHero: true, color: "#e83558", favBuilding: "forge", isSupport: false, soldier: "長槍犬", rival: "guanyu", imgBattle: "assets/heroes/battle/neutral/lubu.png", imgCasual: "assets/heroes/casual/lubu_casual.png", imgDemon: "assets/heroes/demon/lubu_demon.png", tree: makeTree("貼地衝鋒", "無雙修羅", "破甲") },
    { id: "diaochan",     faction: "neutral", hasArt: true,  name: "貂蟬",   breed: "博美",     fullName: "博美・貂蟬",     role: "控場", dmgType: "magic",   elem: "wind",    lifeSkill: "govern",  cost: 64,  atk: 3, cd: 1.02, crit: 0.18, critDmg: 1.65, rangeTier: 3, range: 2.75, targets: 3, stun: 0.38, color: "#d95b9e", favBuilding: "hall",     isSupport: false, soldier: "弓箭犬",     rival: "lubu",     imgBattle: "assets/heroes/battle/neutral/diaochan.png", imgCasual: "assets/heroes/casual/diaochan_casual.png", imgDemon: "assets/heroes/demon/diaochan_demon.png", tree: makeTree("閉月魅舞", "離間震懾", "控場") },
    { id: "huatuo",       faction: "neutral", hasArt: true,  name: "華佗",   breed: "米格魯",   fullName: "米格魯・華佗",   role: "輔助", dmgType: "support", elem: "light",   lifeSkill: "cook",    cost: 58,  atk: 0, cd: 3.80, crit: 0,    critDmg: 1.50, rangeTier: 0, range: 0,    targets: 0, color: "#3cb882", favBuilding: "bbq",      isSupport: true,  soldier: "神醫救急犬", rival: "caocao",   imgBattle: "assets/heroes/battle/neutral/huatuo.png",   imgCasual: "assets/heroes/casual/huatuo_casual.png",   imgDemon: "assets/heroes/demon/huatuo_demon.png",   tree: makeSupportTree("青囊妙手", "麻沸散陣") },
    { id: "demon_guanyu", faction: "neutral", hasArt: true,  name: "魔關羽", breed: "魔煞貴賓", fullName: "魔煞貴賓・關羽", role: "群攻", dmgType: "magic",   elem: "thunder", lifeSkill: "smith",   cost: 210, atk: 7, cd: 0.94, crit: 0.25, critDmg: 1.90, rangeTier: 2, range: 2.15, targets: 3, upCostMul: 1.45, lvAtkStep: 3, isBossHero: true, color: "#9c2be8", favBuilding: "forge", isSupport: false, soldier: "重盾犬", rival: "lubu", imgBattle: "assets/heroes/battle/neutral/demon_guanyu.png", imgCasual: "assets/heroes/casual/demon_guanyu_casual.png", imgDemon: "assets/heroes/demon/demon_guanyu_demon.png", tree: makeTree("魔龍滅世", "雷煞斬魂", "群攻") }
  ];

  const buildings = [
    // 🏛️ 軍政核心（限蓋 1 棟，必須興建才解鎖對應功能，升 Lv.3 進階外觀）
    { id: "hall",     cat: "core",  multi: false, canGarrison: true,  prosperity: 35, name: "主公府",     ico: "🏯", w: 3, h: 3, wood: 30, meat: 10, resKey: "wood", rate: 10, color: "#d69e36", lifeSkill: "govern",  actionLabel: "拓荒／軍功", img: "assets/village/buildings/bldg_mansion.png",  imgLv3: "assets/village/buildings/bldg_mansion_lv3.png",  desc: "封地核心：拓荒解鎖 12 處山水地基、軍功兌換商店，升 Lv.3 擴編至 15 席！" },
    { id: "bbq",      cat: "core",  multi: false, canGarrison: true,  prosperity: 28, name: "犬王烤肉坊", ico: "🍖", w: 3, h: 3, wood: 25, meat: 0,  resKey: "meat", rate: 14, color: "#d95b38", lifeSkill: "cook",    actionLabel: "動態便當",   img: "assets/village/buildings/bldg_bbq.png",      imgLv3: "assets/village/buildings/bldg_bbq_lv3.png",      desc: "穩定產出🍖生肉與🦴骨頭，並解鎖【動態剋屬和牛便當】（柴犬外送員送達戰場）" },
    { id: "forge",    cat: "core",  multi: false, canGarrison: true,  prosperity: 26, name: "百煉鍛造坊", ico: "⚒️", w: 2, h: 2, wood: 20, meat: 10, resKey: "iron", rate: 8,  color: "#7f8f9e", lifeSkill: "smith",   actionLabel: "打鐵／神話", img: "assets/village/buildings/bldg_forge.png",    imgLv3: "assets/village/buildings/bldg_forge_lv3.png",    desc: "解鎖神兵鍛造、定向圖紙打造、指定部位鍛造券、升星、神話昇華與重鑄！" },
    { id: "academy",  cat: "core",  multi: false, canGarrison: true,  prosperity: 26, name: "觀星演武院", ico: "🔭", w: 2, h: 2, wood: 22, meat: 14, resKey: "wood", rate: 7,  color: "#7f5ce6", lifeSkill: "scholar", actionLabel: "培養／天賦", img: "assets/village/buildings/bldg_academy.png",  imgLv3: "assets/village/buildings/bldg_academy_lv3.png",  desc: "解鎖武將特訓升等、4 槽配裝更換與 4 階預覽式技能天賦樹研習！" },
    { id: "barracks", cat: "core",  multi: false, canGarrison: true,  prosperity: 30, name: "護國兵營",   ico: "⛺", w: 3, h: 3, wood: 32, meat: 14, resKey: "iron", rate: 8,  color: "#3d8cc4", lifeSkill: "drill",   actionLabel: "犬兵／誓師", img: "assets/village/buildings/bldg_barracks.png", imgLv3: "assets/village/buildings/bldg_barracks_lv3.png", desc: "解鎖戰場路面犬兵助戰，並可發動【出征誓師】讓下場犬兵速出＋2×傷害＋多擋 1 敵！" },
    { id: "kennel",   cat: "core",  multi: false, canGarrison: true,  prosperity: 22, name: "木香豪華犬舍", ico: "🏠", w: 2, h: 2, wood: 16, meat: 8,  resKey: "meat", rate: 6,  color: "#5ba668", lifeSkill: null,      actionLabel: "梳毛／兌換", img: "assets/village/buildings/bldg_kennel.png",   imgLv3: "assets/village/buildings/bldg_kennel_lv3.png",   desc: "解鎖免費定時【梳毛領🐾獸皮＆🦴骨頭】與獸皮換生肉／鐵礦／骨頭！" },

    // 🛏️ 民生社區（每棟都有獨家戰略功能，可多蓋並衝高繁榮度解鎖永久戰鬥增益！）
    { id: "dorm",     cat: "civic", multi: true,  canGarrison: true,  prosperity: 25, name: "武將宿舍",   ico: "🛏️", w: 2, h: 2, wood: 24, meat: 10, resKey: "wood", rate: 7,  color: "#8f6f46", lifeSkill: null,      actionLabel: "開局魔氣",   img: "assets/village/buildings/bldg_dorm.png",     imgLv3: "assets/village/buildings/bldg_dorm.png",         desc: "每棟讓全軍下場開局自帶 +10% 初始魔氣（最多3棟=+30%）並大幅降低摸魚率！" },
    { id: "onsen",    cat: "civic", multi: true,  canGarrison: true,  prosperity: 35, name: "犬湯溫泉",   ico: "♨️", w: 3, h: 3, wood: 34, meat: 16, resKey: "fur",  rate: 5,  color: "#3f9c8f", lifeSkill: null,      actionLabel: "溫泉祭1.5×", img: "assets/village/buildings/bldg_onsen.png",    imgLv3: "assets/village/buildings/bldg_onsen.png",        desc: "產出🐾獸皮、🐾2換🦴3骨頭，獨享【全村溫泉祭】180秒全村1.5×產出＋全體爆幹勁！" },
    { id: "market",   cat: "civic", multi: true,  canGarrison: true,  prosperity: 30, name: "犬村市集",   ico: "🏮", w: 2, h: 2, wood: 26, meat: 12, resKey: "iron", rate: 7,  color: "#c96a38", lifeSkill: null,      actionLabel: "商貿／骨頭", img: "assets/village/buildings/bldg_market.png",  imgLv3: "assets/village/buildings/bldg_market.png",       desc: "解鎖商隊貿易：可用多餘木材換生肉／鐵礦（🪵40→🍖20/🔩15）並買叫工🦴骨頭！" },
    { id: "teahouse", cat: "civic", multi: true,  canGarrison: false, prosperity: 20, name: "觀景茶亭",   ico: "🍵", w: 2, h: 2, wood: 18, meat: 6,  resKey: "wood", rate: 5,  color: "#5b8c64", lifeSkill: null,      actionLabel: "品茗／錦囊", img: "assets/village/buildings/bldg_teahouse.png", imgLv3: "assets/village/buildings/bldg_teahouse.png",     desc: "每棟提升戰場擊殺銅錢 +4%（上限+12%）與史詩錦囊機率，還可【品茶悟道】獲錦囊免費重抽！" }
  ];

  // 🏞️ v0.6.0 手繪山水全景犬村：12 處精準對齊草地的建造地基槽位（無重疊、免鋪格！）
  const VILLAGE_PLOTS = [
    { id: "p0",  nx: 0.42, ny: 0.46, tierNeed: 0, scale: 1.16, label: "中上主宅高台", defaultBldg: "hall" },
    { id: "p1",  nx: 0.21, ny: 0.63, tierNeed: 0, scale: 1.04, label: "橋畔煙火坡",   defaultBldg: "bbq" },
    { id: "p2",  nx: 0.72, ny: 0.44, tierNeed: 0, scale: 1.05, label: "右上演武坪",   defaultBldg: "academy" },
    { id: "p3",  nx: 0.76, ny: 0.69, tierNeed: 0, scale: 1.02, label: "東南鍛造坪",   defaultBldg: "forge" },
    { id: "p4",  nx: 0.62, ny: 0.61, tierNeed: 0, scale: 1.04, label: "中右校場坪",   defaultBldg: "barracks" },
    { id: "p5",  nx: 0.26, ny: 0.41, tierNeed: 0, scale: 0.96, label: "柳蔭花坪",     defaultBldg: "kennel" },
    { id: "p6",  nx: 0.85, ny: 0.55, tierNeed: 1, scale: 0.96, label: "東側商貿口",   defaultBldg: "market" },
    { id: "p7",  nx: 0.12, ny: 0.48, tierNeed: 1, scale: 0.95, label: "西側桃花居",   defaultBldg: "dorm" },
    { id: "p8",  nx: 0.55, ny: 0.84, tierNeed: 1, scale: 0.95, label: "南坡賞花坪",   defaultBldg: "teahouse" },
    { id: "p9",  nx: 0.87, ny: 0.41, tierNeed: 2, scale: 0.98, label: "竹林湯泉角",   defaultBldg: "onsen" },
    { id: "p10", nx: 0.34, ny: 0.74, tierNeed: 2, scale: 0.94, label: "橋頭石徑坪",   defaultBldg: null },
    { id: "p11", nx: 0.85, ny: 0.80, tierNeed: 2, scale: 0.94, label: "竹石觀景坪",   defaultBldg: null }
  ];

  // 🐾 沿著全景山水黃土大道與木橋鋪設的漫步路徑節點圖（犬將只走實路，絕不踩水飛山！）
  const VILLAGE_PATH_NODES = [
    { id: "n0",  nx: 0.10, ny: 0.88, label: "🌉過木橋",   links: ["n1"] },
    { id: "n1",  nx: 0.18, ny: 0.82, label: "🎣橋上看溪", links: ["n0", "n2"] },
    { id: "n2",  nx: 0.28, ny: 0.75, label: "🚶踏青散步", links: ["n1", "n3"] },
    { id: "n3",  nx: 0.38, ny: 0.69, label: "🌸賞花巡村", links: ["n2", "n4"] },
    { id: "n4",  nx: 0.45, ny: 0.64, label: "⚔️廣場練武", links: ["n3", "n5", "n8", "n11"] },
    { id: "n5",  nx: 0.35, ny: 0.57, label: "🍖聞烤肉香", links: ["n4", "n6"] },
    { id: "n6",  nx: 0.28, ny: 0.50, label: "🌸賞桃花",   links: ["n5", "n7"] },
    { id: "n7",  nx: 0.24, ny: 0.44, label: "🎋柳下乘涼", links: ["n6"] },
    { id: "n8",  nx: 0.56, ny: 0.57, label: "🚶逛山寨路", links: ["n4", "n9"] },
    { id: "n9",  nx: 0.59, ny: 0.49, label: "📜看兵書",   links: ["n8", "n10"] },
    { id: "n10", nx: 0.51, ny: 0.40, label: "🌊看溪吹風", links: ["n9"] },
    { id: "n11", nx: 0.55, ny: 0.72, label: "🐕巡邏街口", links: ["n4", "n12"] },
    { id: "n12", nx: 0.66, ny: 0.79, label: "🍵歇腳乘涼", links: ["n11", "n13"] },
    { id: "n13", nx: 0.77, ny: 0.88, label: "🎋竹林聽風", links: ["n12"] }
  ];

  // 🌸 底部建造抽屜第 3 頁「道路與林木」：永久景觀裝潢升級（直接於山水畫布增添動態景緻＋衝繁榮度！）
  const VILLAGE_DECORS = [
    { id: "dec_blossom",  ico: "🌸", name: "滿園落櫻桃花", wood: 25, pros: 25, img: "assets/village/tiles/prop_peach_tree.png",    desc: "全村桃花加倍盛開，空中持續飄落柔美粉櫻花瓣！" },
    { id: "dec_pawpath",  ico: "🐾", name: "青石犬印步道", wood: 30, pros: 30, img: "assets/village/tiles/tile_village_cobble.jpg", desc: "沿黃土主幹道鑲嵌手繪青石板與可愛犬掌印！" },
    { id: "dec_lanterns", ico: "🏮", name: "古風夜幕燈籠", wood: 35, pros: 35, img: "assets/village/tiles/prop_stone_lantern.png",  desc: "橋頭與十字路口立起暖金石燈籠，傍晚與深夜柔和點亮！" },
    { id: "dec_bamboo",   ico: "🎋", name: "翠竹錦鯉荷塘", wood: 45, pros: 45, img: "assets/village/tiles/prop_bamboo.png",         desc: "溪水與上遊湖泊綻放水墨荷葉並有錦鯉悠游蕩漾！" },
    { id: "dec_banners",  ico: "🚩", name: "無雙將旗旌表", wood: 60, pros: 60, img: "assets/village/tiles/prop_pine_tree.png",      desc: "於山寨廣場與橋頭豎立本國帥旗，迎風飄揚氣勢十足！" },
    { id: "dec_archway",  ico: "⛩️", name: "犬山寨迎賓牌坊", wood: 80, pros: 80, img: "assets/village/buildings/bldg_mansion.png",   desc: "於石橋入口築起氣派古風山門牌坊，全村威望大漲！" }
  ];

  // 保留舊筆刷表供舊存檔繁榮度相容與自動化驗證參考
  const VILLAGE_BRUSHES = [
    { id: "tile_path",    kind: "tile", val: "path",    ico: "🛣️", name: "青石馬路", wood: 2, pros: 2 },
    { id: "tile_cobble",  kind: "tile", val: "cobble",  ico: "🪨", name: "古韻鵝卵石", wood: 3, pros: 3 },
    { id: "tile_wood",    kind: "tile", val: "wood",    ico: "🪵", name: "杉木棧道", wood: 2, pros: 2 },
    { id: "tile_plaza",   kind: "tile", val: "plaza",   ico: "🏛️", name: "青玉廣場", wood: 3, pros: 3 },
    { id: "tile_petal",   kind: "tile", val: "petal",   ico: "🌸", name: "落櫻草地", wood: 2, pros: 2 },
    { id: "tile_pond",    kind: "tile", val: "pond",    ico: "🌊", name: "碧波湖泊", wood: 4, pros: 4 },
    { id: "tile_sand",    kind: "tile", val: "sand",    ico: "🏖️", name: "暖金沙灘", wood: 2, pros: 3 },
    { id: "tile_grass",   kind: "tile", val: "grass",   ico: "🟩", name: "還原草地", wood: 0, pros: 0 },
    { id: "prop_peach",   kind: "prop", val: "peach",   ico: "🌺", name: "種桃花樹", wood: 4, pros: 5 },
    { id: "prop_bamboo",  kind: "prop", val: "bamboo",  ico: "🎋", name: "種翠竹林", wood: 4, pros: 5 },
    { id: "prop_pine",    kind: "prop", val: "pine",    ico: "🌲", name: "種迎客松", wood: 5, pros: 6 },
    { id: "prop_lantern", kind: "prop", val: "lantern", ico: "🏮", name: "擺石燈籠", wood: 3, pros: 4 },
    { id: "prop_erase",   kind: "prop", val: "",        ico: "🧹", name: "剷除造景", wood: 0, pros: 0 }
  ];

  const PROSPERITY_TIERS = [
    { min: 0,   name: "荒郊犬村", bonus: 0.00, startGold: 0,  gateHpAdd: 0, critAdd: 0,    offlineHrs: 0, w1BonusCard: false, bpBonus: 0,    battleDesc: "建設犬村提升繁榮度，即可解鎖永久出征戰鬥加成！" },
    { min: 100, name: "桃園小鎮", bonus: 0.12, startGold: 20, gateHpAdd: 0, critAdd: 0,    offlineHrs: 0, w1BonusCard: false, bpBonus: 0,    battleDesc: "出征開局銅錢 +20（💰230 起步）" },
    { min: 220, name: "錦繡縣城", bonus: 0.25, startGold: 20, gateHpAdd: 3, critAdd: 0,    offlineHrs: 0, w1BonusCard: false, bpBonus: 0,    battleDesc: "開局銅錢 +20 · 單人犬村防禦上限 +3（❤️23）" },
    { min: 380, name: "三國名都", bonus: 0.40, startGold: 20, gateHpAdd: 3, critAdd: 0.05, offlineHrs: 8, w1BonusCard: false, bpBonus: 0,    battleDesc: "開局+20金 · 防禦+3 · 全軍暴擊 +5% · 解鎖 8 小時離線掛機收益！" },
    { min: 600, name: "無雙帝城", bonus: 0.60, startGold: 20, gateHpAdd: 3, critAdd: 0.05, offlineHrs: 8, w1BonusCard: true,  bpBonus: 0.15, battleDesc: "以上全部 ＋ W1 開局免費抽 1 張軍師錦囊 ＋ 製作圖掉率 +15%！" }
  ];

  // 20 波物防／魔防分化波次（杜絕秒殺波＋逼出物理/法師/遠距/碎盾/破甲協作！）
  function build20Waves(elemOrder, scale) {
    const out = [];
    for (let w = 1; w <= 20; w++) {
      const elem = elemOrder[(w - 1) % elemOrder.length];
      const isBoss = w === 20;
      const isElite = w === 5 || w === 10 || w === 15;
      const flying = (w >= 8 && w % 5 === 3);
      // v0.4.5 12~15 席精修平衡曲線：修平 W5/W13~W15 血量斷崖、補足中後期擊殺銅錢(5/9/62)與溫和飛怪血量(0.78×)！
      const earlyCounts = { 1: 8, 2: 10, 3: 11, 4: 13 };
      const count = isBoss ? 9 : (earlyCounts[w] || (isElite ? 14 + Math.floor(w * 0.48) : 14 + Math.floor(w * 0.65)));
      const earlyHpMul = w === 1 ? 0.70 : (w === 2 ? 0.78 : (w === 3 ? 0.88 : (w === 4 ? 0.95 : 1.0)));
      const lateMul = w >= 12 ? (1 + (w - 11) * 0.024) : 1.0;
      let baseHp = Math.max(10, Math.round((15 + w * 4.7 + (w * w) * 0.45) * scale * earlyHpMul * lateMul));
      if (flying) baseHp = Math.round(baseHp * 0.78);
      const shield = (w >= 4 && (w % 3 === 1 || isElite || isBoss)) ? Math.round(baseHp * (isBoss ? 0.80 : (isElite ? 0.62 : 0.48))) : 0;

      // 物防／魔防交替強化：高物防 56%（需法師或破甲）、高魔防 62%（需物理或遠距狙擊）
      let armor = 0, mdef = 0, defTag = "";
      if (isBoss) { armor = 0.40; mdef = 0.36; defTag = "雙防"; }
      else if (w >= 6 && (w % 4 === 2 || isElite)) { armor = 0.56; mdef = 0.05; defTag = "高物防"; }
      else if (w >= 5 && (w % 4 === 1 || w === 9 || w === 17 || w === 19)) { armor = 0.05; mdef = 0.62; defTag = "高魔防"; }

      out.push({
        wave: w, elem, count, isBoss, isElite, flying,
        hp: isBoss ? Math.round(baseHp * 5.0) : (isElite ? Math.round(baseHp * 1.36) : baseHp),
        escortHp: Math.round(baseHp * 1.34),
        shield, armor, mdef, defTag,
        speed: isBoss ? 0.50 : (flying ? 0.72 : (w <= 2 ? 0.62 : (0.68 + (scale > 1.25 && w <= 12 ? 0.05 : 0)))),
        spawnGap: isBoss ? 0.85 : (w <= 2 ? 1.12 : Math.max(0.44, 0.96 - w * 0.022)),
        goldPerKill: isBoss ? 62 : (isElite ? 9 : 5)
      });
    }
    return out;
  }

  // 隨機生成本場「戰鼓攻速台」（不可放武將，周圍 8 格高台武將吃 +30% 攻速 / +15% 攻擊 / 反隱！）
  function rollRandomDrums(stage, seedNum) {
    if (!stage) return [];
    const need = stage.drumCount || (stage.cols <= 5 ? 1 : 2);
    const pathSet = new Set(stage.path.map(([c, r]) => `${c},${r}`));
    let s = Math.abs(Math.floor(seedNum != null ? seedNum : (Date.now() + Math.random() * 99999))) + 31;
    const rng = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

    const cands = [];
    for (let r = 1; r < stage.rows - 1; r++) {
      for (let c = 0; c < stage.cols; c++) {
        if (pathSet.has(`${c},${r}`)) continue;
        // 優先挑選「旁邊至少有 1 格道路」且「周圍至少有 2 格高台可站武將」的絕佳戰術位置
        let adjRoad = 0, adjHigh = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nc = c + dc, nr = r + dr;
            if (nc < 0 || nc >= stage.cols || nr < 0 || nr >= stage.rows) continue;
            if (pathSet.has(`${nc},${nr}`)) adjRoad++;
            else adjHigh++;
          }
        }
        if (adjRoad >= 1 && adjHigh >= 2) cands.push(`${c},${r}`);
      }
    }
    for (let i = cands.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [cands[i], cands[j]] = [cands[j], cands[i]];
    }
    const picked = [];
    for (const key of cands) {
      const [c1, r1] = key.split(",").map(Number);
      // 兩座戰鼓之間保持至少 2 格距離，避免重疊浪費
      if (picked.every(pk => { const [c2, r2] = pk.split(",").map(Number); return Math.hypot(c1 - c2, r1 - r2) >= 2.2; })) {
        picked.push(key);
        if (picked.length >= need) break;
      }
    }
    return picked;
  }

  const stages = [
    {
      id: "bamboo_1", bannerImg: "assets/ui/banner_ch1.jpg", name: "第一章・犬村竹林外圍", shortName: "竹林 5×9", biome: "bamboo", bossName: "魔罐牛魔王", bossImg: "assets/enemies/enemy_boss_bull.png",
      bossSkill: { id: "bull_charge", name: "蠻牛狂衝", ico: "🐂", desc: "移速+45%霸體衝鋒3.5秒並震退前方犬兵！" },
      diffLabel: "20 波 · 保衛犬村 5×9", cols: 5, rows: 9, drumCount: 1,
      // 伏擊草叢嚴格設在前段(路6/20)，絕不靠近終點犬村大門！戰鼓由每場隨機生成
      special: { mud: ["2,5"], bush: ["0,2"], drum: [] },
      rewards: {
        w5:  { wood: 20, meat: 16, iron: 9,  bpPool: ["wpn_iron_dao", "wpn_crossbow", "arm_cone", "trk_bone"] },
        w10: { wood: 28, meat: 24, iron: 14, bpPool: ["wpn_silver_sp", "wpn_frost_sp", "mnt_roomba", "trk_wagyu"] },
        w15: { wood: 38, meat: 30, iron: 18, bpPool: ["wpn_bagua_fan", "arm_frisbee", "trk_leash"] },
        w20: { wood: 58, meat: 48, iron: 26, bpPool: ["wpn_guandao", "trk_jadeseal"] }
      },
      path: [[2,0],[2,1],[1,1],[0,1],[0,2],[0,3],[1,3],[2,3],[3,3],[4,3],[4,4],[4,5],[3,5],[2,5],[1,5],[0,5],[0,6],[0,7],[1,7],[2,7],[2,8]],
      waves: build20Waves(["earth", "ice", "wind", "thunder", "fire"], 0.96),
      introStory: {
        title: "序章・犬村大警報！保衛家園",
        img: "assets/story/prologue_meteor.jpg",
        lines: [
          { spk: "旁白（說書犬）", txt: "黃昏的桃園犬村正飄著烤肉香——一顆紫黑魔氣罐頭天降砸毀外圍烤爐，大批妖獸循著肉香直撲【犬村大門】而來！" },
          { spk: "灰貴賓・關羽", txt: "身後就是咱們的【犬村】，絕不能讓妖獸跨進村門半步！把武將佈在隨機出現的【🥁戰鼓攻速台】周圍 8 格，一起死守犬村！" }
        ],
        cta: "🛡️ 死守犬村！"
      }
    },
    {
      id: "peach_2", bannerImg: "assets/ui/banner_ch2.jpg", name: "第二章・犬村雙橋防線", shortName: "雙橋 6×10", biome: "chibi", bossName: "雙橋毒蛟王", bossImg: "assets/enemies/enemy_boss_jiao.png",
      bossSkill: { id: "jiao_stealth", name: "毒霧潛行", ico: "🐍", desc: "潛行3.2秒避開遠距鎖定並再生25%魔盾！" },
      diffLabel: "20 波 · 雙橋護村 6×10", cols: 6, rows: 10, drumCount: 2,
      special: { mud: ["4,3","2,7"], bush: ["0,2"], drum: [] },
      rewards: {
        w5:  { wood: 26, meat: 20, iron: 12, bpPool: ["wpn_silver_sp", "wpn_frost_sp", "trk_wagyu"] },
        w10: { wood: 38, meat: 30, iron: 18, bpPool: ["wpn_flame_fan", "mnt_rockhorse", "arm_frisbee"] },
        w15: { wood: 50, meat: 40, iron: 24, bpPool: ["wpn_sunbow", "arm_dragonmail", "trk_dryer"] },
        w20: { wood: 80, meat: 65, iron: 36, bpPool: ["wpn_halberd", "mnt_chitu"] }
      },
      path: [[2,0],[2,1],[1,1],[0,1],[0,2],[0,3],[1,3],[2,3],[3,3],[4,3],[5,3],[5,4],[5,5],[4,5],[3,5],[2,5],[1,5],[1,6],[1,7],[2,7],[3,7],[4,7],[4,8],[4,9]],
      waves: build20Waves(["ice", "fire", "earth", "wind", "thunder"], 1.25),
      introStory: {
        title: "第二章・雙橋截擊・阻敵於村外",
        img: "assets/heroes/demon/lubu_demon.png",
        lines: [{ spk: "杜賓・曹操", txt: "妖獸改從水路雙橋包抄犬村！守住橋頭泥濘殺區、把輸出架在戰鼓旁，讓牠們連犬村的屋頂都摸不到！" }],
        cta: "🔥 守住雙橋！"
      }
    },
    {
      id: "hulao_3", bannerImg: "assets/ui/banner_ch3.jpg", name: "第三章・犬村外城石牆", shortName: "城牆 6×10", biome: "wall", bossName: "虎牢魔猿王", bossImg: "assets/enemies/enemy_boss_ape.png",
      bossSkill: { id: "ape_roar", name: "震山魔吼", ico: "🦍", desc: "震懾周圍武將延遲攻擊1.8秒並提升雙防+10%！" },
      diffLabel: "20 波 · 城牆防禦 6×10", cols: 6, rows: 10, drumCount: 2,
      special: { mud: ["1,3","3,7"], bush: ["5,2"], drum: [] },
      rewards: {
        w5:  { wood: 32, meat: 24, iron: 15, bpPool: ["wpn_silver_sp", "arm_cone"] },
        w10: { wood: 44, meat: 34, iron: 22, bpPool: ["wpn_flame_fan", "arm_frisbee"] },
        w15: { wood: 58, meat: 46, iron: 28, bpPool: ["arm_dragonmail", "mnt_rockhorse"] },
        w20: { wood: 92, meat: 74, iron: 42, bpPool: ["wpn_halberd", "mnt_chitu"] }
      },
      path: [[3,0],[3,1],[4,1],[5,1],[5,2],[5,3],[4,3],[3,3],[2,3],[1,3],[0,3],[0,4],[0,5],[1,5],[2,5],[3,5],[4,5],[4,6],[4,7],[3,7],[2,7],[1,7],[1,8],[1,9]],
      waves: build20Waves(["fire", "earth", "thunder", "ice", "wind"], 1.48),
      introStory: {
        title: "第三章・城牆保衛戰",
        img: "assets/story/story_ch3_hulao.jpg",
        lines: [{ spk: "狐狸犬・周瑜", txt: "重甲野豬軍團逼近犬村外城石牆！前段草叢暗藏伏兵，務必在進村前把護盾與重甲全轟碎！" }],
        cta: "🛡️ 固守城牆！"
      }
    },
    {
      id: "changban_4", bannerImg: "assets/ui/banner_ch4.jpg", name: "第四章・長坂秋林阻敵", shortName: "長坂 6×10", biome: "autumn", bossName: "長坂妖狐王", bossImg: "assets/enemies/enemy_boss_fox.png",
      bossSkill: { id: "fox_shift", name: "狐影幻形", ico: "🦊", desc: "即時切換五行屬性並召喚2隻高速妖狐分身！" },
      diffLabel: "20 波 · 迷霧伏擊", cols: 6, rows: 10, drumCount: 2,
      special: { mud: ["3,5","2,7"], bush: ["0,2","5,4"], drum: [] },
      rewards: {
        w5:  { wood: 36, meat: 28, iron: 18, bpPool: ["trk_wagyu", "mnt_roomba"] },
        w10: { wood: 48, meat: 38, iron: 25, bpPool: ["wpn_bagua_fan", "trk_leash"] },
        w15: { wood: 64, meat: 50, iron: 32, bpPool: ["trk_dryer", "arm_dragonmail"] },
        w20: { wood: 104, meat: 82, iron: 48, bpPool: ["wpn_guandao", "wpn_halberd"] }
      },
      path: [[2,0],[2,1],[1,1],[0,1],[0,2],[0,3],[1,3],[2,3],[3,3],[4,3],[5,3],[5,4],[5,5],[4,5],[3,5],[2,5],[1,5],[1,6],[1,7],[2,7],[3,7],[3,8],[3,9]],
      waves: build20Waves(["wind", "ice", "fire", "earth", "thunder"], 1.65),
      introStory: {
        title: "第四章・秋林迷霧・反隱阻敵",
        img: "assets/story/story_ch4_changban.jpg",
        lines: [{ spk: "黃金獵犬・趙雲", txt: "妖獸借道犬村北側秋林想趁霧潛行偷襲！在前線草叢旁佈好近戰與犬兵把牠們揪出來！" }],
        cta: "⚔️ 林中迎敵！"
      }
    },
    {
      id: "snow_5", bannerImg: "assets/ui/banner_ch5.jpg", name: "第五章・寒松雪原護村", shortName: "雪原 6×10", biome: "snow", bossName: "寒松冰熊王", bossImg: "assets/enemies/enemy_boss_bear.png",
      bossSkill: { id: "bear_frost", name: "極地冰封", ico: "🐻‍❄️", desc: "凍結周圍武將攻速-35%(4.5秒)並再生35%冰盾！" },
      diffLabel: "20 波 · 霜雪防線", cols: 6, rows: 10, drumCount: 2,
      special: { mud: ["1,3","3,7"], bush: ["4,2"], drum: [] },
      rewards: {
        w5:  { wood: 42, meat: 32, iron: 22, bpPool: ["wpn_frost_sp", "arm_frisbee"] },
        w10: { wood: 56, meat: 44, iron: 28, bpPool: ["wpn_flame_fan", "mnt_rockhorse"] },
        w15: { wood: 72, meat: 58, iron: 36, bpPool: ["arm_dragonmail", "trk_jadeseal"] },
        w20: { wood: 118, meat: 95, iron: 55, bpPool: ["mnt_chitu", "wpn_halberd"] }
      },
      path: [[1,0],[1,1],[2,1],[3,1],[4,1],[4,2],[4,3],[3,3],[2,3],[1,3],[1,4],[1,5],[2,5],[3,5],[4,5],[4,6],[4,7],[3,7],[2,7],[2,8],[2,9]],
      waves: build20Waves(["ice", "thunder", "earth", "wind", "fire"], 1.85),
      introStory: {
        title: "第五章・風雪壓境・寸步不讓",
        img: "assets/story/story_ch5_snow.jpg",
        lines: [{ spk: "阿富汗・司馬懿", txt: "大雪封山，妖獸大舉南下欲踏平犬村！集中資源升滿主力等級，讓牠們有來無回！" }],
        cta: "❄️ 雪中佈陣！"
      }
    },
    {
      id: "wuzhang_6", bannerImg: "assets/ui/banner_ch6.jpg", name: "第六章・五丈原犬村終戰", shortName: "終戰 6×10", biome: "demon", bossName: "五丈魔罐龍王", bossImg: "assets/enemies/enemy_boss_dragon.png",
      bossSkill: { id: "dragon_cataclysm", name: "天雷滅世", ico: "🐉", desc: "召喚3名雷霆護衛、再生30%魔盾並震散全軍20魔氣！" },
      diffLabel: "20 波 · 終局護村", cols: 6, rows: 10, drumCount: 2,
      special: { mud: ["3,3","2,5"], bush: ["0,2","5,4"], drum: [] },
      rewards: {
        w5:  { wood: 48, meat: 38, iron: 26, bpPool: ["wpn_bagua_fan", "trk_dryer"] },
        w10: { wood: 64, meat: 50, iron: 34, bpPool: ["arm_dragonmail", "mnt_rockhorse"] },
        w15: { wood: 84, meat: 66, iron: 44, bpPool: ["wpn_guandao", "trk_jadeseal"] },
        w20: { wood: 140, meat: 110, iron: 68, bpPool: ["wpn_halberd", "mnt_chitu"] }
      },
      path: [[2,0],[2,1],[1,1],[0,1],[0,2],[0,3],[1,3],[2,3],[3,3],[4,3],[5,3],[5,4],[5,5],[4,5],[3,5],[2,5],[1,5],[0,5],[0,6],[0,7],[1,7],[2,7],[3,7],[3,8],[3,9]],
      waves: build20Waves(["thunder", "fire", "ice", "earth", "wind"], 2.10),
      introStory: {
        title: "終章・魔罐龍王總攻犬村！",
        img: "assets/story/story_ch6_wuzhang.jpg",
        lines: [{ spk: "邊牧・諸葛亮", txt: "五丈魔罐龍王親率精銳傾巢總攻【犬村】！這是最關鍵的一仗，善用隨機戰鼓、魔化爆發與全套神兵，守住咱們的家！" }],
        cta: "⚡ 決戰護村！"
      }
    }
  ];

  const DEFAULT_SQUADS = {
    shu: ["guanyu", "huangzhong", "zhaoyun", "zhuge", "machao", "zhangfei", "pangtong", "liubei"],
    wei: ["dianwei", "zhanghe", "zhangliao", "simayi", "xiahoudun", "caoren", "guojia", "caocao"],
    wu:  ["ganning", "sunshangxiang", "taishici", "zhouyu", "zhoutai", "huanggai", "luxun", "sunquan"]
  };

  function getHeroSpecialty(h) {
    if (!h) return "";
    const elIn = ELEM_INNATAS[h.elem];
    const elTxt = elIn ? `｜【${elIn.ico}${elIn.name}】${elIn.short}` : "";
    if (h.id === "liubei") return "全隊攻擊光環＋便當醫療犬（沿路幫高台補魔氣與+20%攻速，抵敵門修補犬村防禦❤️+1）";
    if (h.id === "caocao") return "全隊攻擊光環＋督戰搖旗犬（幫高台+20%攻速/+12%暴擊，並讓附近敵軍易傷+20%）";
    if (h.id === "sunquan") return "全隊攻擊光環＋運糧押鏢犬（沿路撿取💰銅錢，路面灑香油讓敵軍緩速-32%）";
    if (h.id === "huatuo") return "全隊攻擊光環＋神醫救急犬（沿路施放麻沸散+25%攻速/+25%暴傷並破隱，抵敵門補血❤️+1，滿血則轉贈全隊+22魔氣）";
    if (h.isRangedPhys) return `鷹眼賞金（遠距1.55×／對空1.75×）：擊落飛怪掉落💰+4，命中標記+15%易傷${elTxt}`;
    if (h.dmgType === "magic") {
      if (h.role === "控場") return `法術鎮壓控場（${h.targets}目標）：無視高物防，${Math.round((h.stun || 0.3) * 100)}%定身且暈眩目標全隊+20%傷${elTxt}`;
      if (h.isBossHero) return `鬼神法師（高費核心）：${h.targets}目標雷煞橫掃，無視高物防、元素固有效果+40%${elTxt}`;
      return `元素共鳴法師（${h.targets}目標）：專破56%高物防，元素固有效果威力與持續+40%${elTxt}`;
    }
    if (h.role === "碎盾") return `破盾震爆（${h.targets}目標）：對藍盾2.35×傷，破盾瞬間觸發18%範圍真傷＋0.8s震暈${elTxt}`;
    if (h.role === "破甲") return `${h.isBossHero ? "鬼神斬殺破甲：" : "殘血斬殺破甲："}${h.targets}目標100%無視物防，對<30%血目標傷害+35%${elTxt}`;
    if (h.role === "控場") return `近戰鎮壓控場（${h.targets}目標）：${Math.round((h.stun || 0.3) * 100)}%震暈敵軍，被暈目標全隊受擊+20%傷${elTxt}`;
    return `橫掃旋風群攻（${h.targets}目標）：每4擊發動60%大範圍橫掃，貼近草叢可破隱${elTxt}`;
  }
  const ENCYCLOPEDIA = [
    { cat: "核心公式", name: "🧮 傷害與防禦算法", desc: "最終傷害 ＝ 攻擊力 × 光環 × 戰鼓祭壇 × 群體羈絆 × 地形/便當 × 元素相剋 × 暴擊 × (1 - 有效防禦)。【高物防 56%】請派法師或破甲角；【高魔防 62%】請派物理或遠距角；【水藍護盾】一般傷害只打 0.28×，派「碎盾角」直接打 2.35× 秒破並引爆震暈！" },
    { cat: "五行固有", name: "🌈 五大元素固有普攻特效", desc: "【🔥火・灼燒餘燼】3s疊加灼燒DoT(最多3層)；【❄️冰・寒霜碎冰】2.5s緩速-18%，疊滿4層引爆碎冰真傷；【🌪️風・順風連擊】越打越快最高+20%攻速；【🪨岩・震甲破防】削弱敵軍12%雙防3s全隊共享；【⚡雷・連鎖感電】28%彈跳感電45%傷＋回+2魔氣！" },
    { cat: "七大職業", name: "⚔️ 七大職業獨門絕學", desc: "【群攻】每4擊60%範圍橫掃；【碎盾】破盾瞬間引發18%真傷＋0.8s震暈；【破甲】100%無視物防＋對<30%殘血斬殺+35%；【對空】遠距1.55×／對空1.75×＋擊落飛怪掉💰+4與+15%易傷；【控場】被暈目標承受全隊傷害+20%；【法師】元素固有威力與時間+40%；【輔助】全圖光環＋無敵後勤犬！" },
    { cat: "王牌戰鼓", name: "🥁 戰鼓祭壇 ＋ 主動【擊鼓震陣】", desc: "每場隨機生成【🥁戰鼓祭壇】，可直接放王牌主將站上去當「擂鼓主將」（+35%攻 / +45%速 / +12%暴 / +50%魔氣）！周圍 8 格友軍同步享鄰鼓光環（+20%攻 / +28%速 / +6%暴 / +25%魔氣＋反隱）。戰鬥中鼓韻蓄滿 100% 後點擊【🥁擊鼓震陣】（或按鍵 D），立刻震暈周圍敵軍 1 秒＋破隱＋5 秒易傷，並讓鼓陣友軍進入 6 秒「戰意沸騰」！" },
    { cat: "精銳與升等", name: "⚔️ 12~15席大軍團・同名不限人數", desc: "戰前挑選 8 位精銳進點將池，進入戰場後可自由召喚最多 12 隻（主公府 Lv.3 擴至 15 隻）且完全不限同名重複上場！局內升等除了大幅提升攻擊力，每級還額外加 +4% 攻速。" },
    { cat: "四大輔助", name: "👑 劉備／曹操／孫權／華佗功能", desc: "輔助站高台提供【全圖光環（局外養成、裝備與專屬天賦皆可強化光環與派兵冷卻！）】並定時派出無敵後勤犬：劉備沿路補魔氣+20%攻速、走到底回防禦❤️+1；華佗施放青囊麻沸散+25%攻速/+25%暴傷並破隱，滿血走到底轉贈全隊+22魔氣；曹操插旗加暴擊並掛敵軍易傷+20%；孫權沿路撿💰銅錢並灑香油緩速敵軍-32%。" },
    { cat: "戰場地形", name: "🌿 前線草叢 · 🟤 沼澤泥濘 · 🏡 犬村大門", desc: "【🌿 伏擊草叢】設於戰場前半段，怪物踩入潛行 2.6 秒（遠距無法鎖定），須靠貼鄰近戰／法師、犬兵、戰鼓光環或擊鼓震陣破隱。【🟤 沼澤泥濘】敵軍緩速 -40% 且受擊易傷 +18%。【🏡 犬村大門】道路終點即我方家園（滿血 ❤️20），守住即可凱旋！" },
    { cat: "魔化爆發", name: "🩸 蓄魔 100%・14 秒覺醒", desc: "每次普攻累積魔氣，滿 100% 後點擊武將（或按鍵 E 全軍魔化）發動【魔化】：14 秒內傷害 1.45×、攻速 1.28×、暴擊 +12%，群攻角額外多砍 2 目標（魔化期間不受主公光環加成）。" },
    { cat: "模擬犬村", name: "🏡 武將駐守・偷懶叫工・模擬城市", desc: "每棟功能工坊都可指派武將進駐開工（符合擅長工坊再享+30%效率）！駐守武將偶爾會偷溜出去摸魚閒晃導致設施暫停營業，只要餵 1 份【🦴零食】就能秒速叫回開工（多蓋武將宿舍可降低摸魚率）。" }
  ];

  const RIFT_AFFIXES = [
    { id: "double_drum",  ico: "🥁", name: "雙倍戰鼓", desc: "本局高台額外多生 1 座隨機戰鼓（我方火力大增）" },
    { id: "double_rage",  ico: "🩸", name: "魔潮沸騰", desc: "全軍蓄魔速度 +50%，敵軍血量 +12%" },
    { id: "all_shield",   ico: "💎", name: "晶盾浪潮", desc: "全波敵軍皆附加水藍能量護盾（碎盾角必帶！）" },
    { id: "swift_tide",   ico: "💨", name: "疾風敵潮", desc: "全波敵軍移速 +16%，擊殺銅錢額外 +15%" },
    { id: "iron_legion",  ico: "🛡️", name: "厚甲軍團", desc: "全波敵軍物防與魔防 +12%，破甲／法師收益大增" }
  ];

  function generateRandomStage(seedNum, tier) {
    const riftTier = Math.max(1, Math.min(99, Math.floor(Number(tier) || 1)));
    let s = Math.abs(Math.floor(seedNum || (Date.now() % 99999))) + 17 + riftTier * 131;
    const rng = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    const biomeKeys = Object.keys(BIOMES);
    const biomeId = biomeKeys[Math.floor(rng() * biomeKeys.length)];
    const tmpl = stages[Math.floor(rng() * stages.length)];
    const elems = [...ELEM_CYCLE];
    for (let i = elems.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [elems[i], elems[j]] = [elems[j], elems[i]];
    }
    const pathSet = new Set(tmpl.path.map(([c, r]) => `${c},${r}`));
    const pLen = tmpl.path.length;
    const frontRoad = tmpl.path.slice(Math.max(2, Math.floor(pLen * 0.18)), Math.max(4, Math.floor(pLen * 0.48)));
    const vertFront = frontRoad.filter(([c, r]) => pathSet.has(`${c},${r - 1}`));
    const bushPool = vertFront.length ? vertFront : frontRoad;
    const midLateRoad = tmpl.path.slice(Math.floor(pLen * 0.48), Math.max(Math.floor(pLen * 0.52), pLen - 3));
    const mud = [], bush = [], drum = [];
    if (bushPool.length) {
      const b1 = bushPool[Math.floor(rng() * bushPool.length)];
      bush.push(`${b1[0]},${b1[1]}`);
    }
    if (midLateRoad.length) {
      const m1 = midLateRoad[Math.floor(rng() * midLateRoad.length)];
      mud.push(`${m1[0]},${m1[1]}`);
    }

    // 抽 1~2 條無盡裂隙詞綴（Tier 5+ 起出現 2 條詞綴！）
    const afxPool = [...RIFT_AFFIXES];
    for (let i = afxPool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [afxPool[i], afxPool[j]] = [afxPool[j], afxPool[i]];
    }
    const riftAffixes = afxPool.slice(0, riftTier >= 5 ? 2 : 1);
    const afxIds = new Set(riftAffixes.map(a => a.id));

    const scale = Number((1.45 + (riftTier - 1) * 0.18).toFixed(2));
    const waves = build20Waves(elems, scale).map(w => {
      const nw = { ...w };
      if (afxIds.has("double_rage")) nw.hp = Math.round(nw.hp * 1.12);
      if (afxIds.has("all_shield") && !nw.shield) nw.shield = Math.round(nw.hp * 0.42);
      if (afxIds.has("swift_tide")) {
        nw.speed = Number((nw.speed * 1.16).toFixed(3));
        nw.goldPerKill = Math.round(nw.goldPerKill * 1.15);
      }
      if (afxIds.has("iron_legion")) {
        nw.armor = Math.min(0.68, Number(((nw.armor || 0) + 0.12).toFixed(2)));
        nw.mdef = Math.min(0.68, Number(((nw.mdef || 0) + 0.12).toFixed(2)));
      }
      return nw;
    });

    const rewardScale = 1 + (riftTier - 1) * 0.12;
    const scaledRewards = {};
    for (const [k, rw] of Object.entries(tmpl.rewards || {})) {
      scaledRewards[k] = {
        wood: Math.round(rw.wood * rewardScale),
        meat: Math.round(rw.meat * rewardScale),
        iron: Math.round(rw.iron * rewardScale),
        bpPool: rw.bpPool
      };
    }

    const baseDrums = tmpl.cols <= 5 ? 1 : 2;
    return {
      id: `rift_t${riftTier}_${seedNum || (s % 9999)}`,
      name: `🌀 無盡裂隙 T${riftTier}・${BIOMES[biomeId].name}`,
      shortName: `裂隙 T${riftTier}`,
      biome: biomeId,
      bossName: tmpl.bossName || "裂隙魔尊",
      bossImg: tmpl.bossImg,
      bossSkill: tmpl.bossSkill,
      isRandom: true,
      isRift: true,
      riftTier,
      riftAffixes,
      diffLabel: `20 波 · 無盡 T${riftTier} (${scale}×) · ${riftAffixes.map(a => a.ico + a.name).join(" / ")}`,
      cols: tmpl.cols, rows: tmpl.rows,
      drumCount: baseDrums + (afxIds.has("double_drum") ? 1 : 0),
      special: { mud, bush, drum },
      rewards: scaledRewards,
      path: tmpl.path,
      waves
    };
  }

  // ==================== v0.5.0~v0.7.0：索敵優先權、三國勢力主公計策、18 張局內軍師錦囊 ====================
  const TARGET_MODES = [
    { id: "first",     label: "最前", ico: "🎯", desc: "優先攻擊最接近犬村的敵軍" },
    { id: "strongest", label: "最強", ico: "💪", desc: "優先鎖定總血盾最高目標／大王" },
    { id: "shield",    label: "碎盾", ico: "💎", desc: "優先攻擊帶有水藍護盾的敵軍" },
    { id: "flying",    label: "對空", ico: "🦇", desc: "優先攔截飛翼黑鴉等飛行敵軍" },
    { id: "farthest",  label: "遠狙", ico: "🏹", desc: "優先瞄準射程最遠目標吃滿 1.55×" }
  ];

  const FACTION_SKILLS = {
    shu: { id: "shu", name: "桃園結義", ico: "🍑", cd: 45, cost: 35, color: "#3ad691", desc: "全軍 6 秒內攻速 +30%、立刻補充全隊 +25 魔氣！" },
    wei: { id: "wei", name: "寒冰封路", ico: "❄️", cd: 45, cost: 35, color: "#6ec5ff", desc: "全場敵軍強制定身 2.2 秒，並掛上 5 秒 +25% 易傷！" },
    wu:  { id: "wu",  name: "赤壁連營", ico: "🔥", cd: 45, cost: 35, color: "#ff784c", desc: "全場敵軍扣除 15% 當前血量、直接削去 50% 藍盾並留 6 秒灼燒！" }
  };

  const TACTICAL_CARDS = [
    { id: "card_thunder_drum", ico: "🥁", name: "雷霆軍鼓", rar: "epic",   desc: "戰鼓蓄能速度 +40%，【擊鼓震陣】音波傷害 +65% 且震暈延長至 1.5 秒", fx: { drumChargeMul: 0.40, drumPowerAdd: 0.65 } },
    { id: "card_rage_surge",  ico: "🩸", name: "破釜沉舟", rar: "epic",   desc: "全軍蓄魔速度 +50%，魔化持續時間延長至 18 秒", fx: { rageMul: 0.50, demonDurAdd: 4 } },
    { id: "card_sky_eye",     ico: "🦅", name: "飛矢破霧", rar: "rare",   desc: "對空傷害 +35%，遠距物理可直接鎖定草叢潛行敵軍", fx: { airDmgAdd: 0.35, antiStealthRanged: 1 } },
    { id: "card_fast_up",     ico: "⚡", name: "兵貴神速", rar: "rare",   desc: "本局全軍升等費用永久 -20%", fx: { upCostDisc: 0.20 } },
    { id: "card_shield_wall", ico: "🛡️", name: "重盾鐵壁", rar: "rare",   desc: "路面重盾犬可同時阻擋 2 隻敵軍，全犬兵壽命 +5 秒", fx: { shieldBlockAdd: 1, solLifeAdd: 5 } },
    { id: "card_interest",    ico: "💰", name: "富國強兵", rar: "epic",   desc: "每波通關額外獲得 10% 當前銅錢利息（上限 +35💰）", fx: { waveInterest: 0.10 } },
    { id: "card_iron_blades", ico: "⚔️", name: "百煉鋒芒", rar: "common", desc: "全軍總攻擊力 +14%", fx: { atkPctAll: 0.14 } },
    { id: "card_wind_drums",  ico: "🥁", name: "疾風戰鼓", rar: "common", desc: "全軍攻速 +16%", fx: { spdAll: 0.16 } },
    { id: "card_sharp_eye",   ico: "💥", name: "鷹眼鎖喉", rar: "rare",   desc: "全軍暴擊率 +10%、暴擊傷害 +25%", fx: { critAll: 0.10, critDmgAll: 0.25 } },
    { id: "card_shatter_pro", ico: "💎", name: "裂盾重鎚", rar: "rare",   desc: "全軍對水藍護盾傷害額外 +45%", fx: { shieldMulAdd: 0.45 } },
    { id: "card_boss_slayer", ico: "👑", name: "斬將奪旗", rar: "epic",   desc: "對精英怪與章節大王傷害 +28%", fx: { bossMulAdd: 0.28 } },
    { id: "card_royal_aura",  ico: "🏯", name: "仁王號令", rar: "rare",   desc: "輔助光環額外 +12% 攻，後勤犬派兵速度 +25%", fx: { supAuraAdd: 0.12, supCdMul: 0.25 } },
    { id: "card_bounty_hunt", ico: "🪙", name: "懸賞軍餉", rar: "common", desc: "擊殺敵軍銅錢 +18%", fx: { goldKillMul: 0.18 } },
    { id: "card_elem_master", ico: "🌈", name: "五行真訣", rar: "epic",   desc: "元素剋制傷害額外 +28%", fx: { elemStrongAdd: 0.28 } },
    { id: "card_armor_crack", ico: "🪓", name: "穿甲破軍", rar: "rare",   desc: "全軍無視敵軍 15% 物防與魔防", fx: { defPenAll: 0.15 } },
    { id: "card_mend_gate",   ico: "❤️", name: "固若金湯", rar: "common", desc: "立刻修復犬村防禦 +3，每 5 波自動回血 +1", fx: { instantHeal: 3, regenEvery5: 1 } },
    { id: "card_lord_tactic", ico: "🚩", name: "妙計連發", rar: "rare",   desc: "勢力主公計策冷卻 -35%、發動費用減免 💰15", fx: { skillCdDisc: 0.35, skillCostDisc: 15 } },
    { id: "card_demon_over",  ico: "👹", name: "修羅降臨", rar: "epic",   desc: "魔化期間增傷再 +35%，且魔化結束返還 30% 魔氣", fx: { demonDmgAdd: 0.35, demonRefund: 30 } }
  ];

  return {
    version, storageKey, ELEMENTS, ELEM_CYCLE, ELEM_INNATAS, CLASS_SIGNATURES, ELEM_COMBOS, GROUP_BONDS,
    getElemMult, getElemCombo, elemBadgeHtml,
    FACTIONS, DIFFICULTIES, RARITY_META, BIOMES, LIFE_SKILLS, EQUIP_SLOTS, EQUIP_TEMPLATES, AFFIX_POOL, RESOURCE_META, LAND_TIERS,
    DEFAULT_SQUADS, getHeroSpecialty, rollRandomDrums, VILLAGE_PLOTS, VILLAGE_PATH_NODES, VILLAGE_DECORS, VILLAGE_BRUSHES, PROSPERITY_TIERS,
    TARGET_MODES, FACTION_SKILLS, TACTICAL_CARDS, RIFT_AFFIXES,
    heroes, buildings, stages, generateRandomStage, ENCYCLOPEDIA
  };
})();
