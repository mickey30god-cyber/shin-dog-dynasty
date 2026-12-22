window.SHIN_DATA = (function () {
  const version = "v0.1.6";
  const storageKey = "shinDog_v1_save";

  // 統一五元素定義與相剋循環：火 → 冰 → 風 → 岩 → 雷 → 火
  const ELEMENTS = {
    fire:    { id: "fire",    name: "火", ico: "🔥", color: "#ff724c", beats: "ice" },
    ice:     { id: "ice",     name: "冰", ico: "❄️", color: "#68e1ff", beats: "wind" },
    wind:    { id: "wind",    name: "風", ico: "🌪️", color: "#5beea8", beats: "earth" },
    earth:   { id: "earth",   name: "岩", ico: "🪨", color: "#ebb95c", beats: "thunder" },
    thunder: { id: "thunder", name: "雷", ico: "⚡", color: "#c48aff", beats: "fire" },
    light:   { id: "light",   name: "仁", ico: "✨", color: "#ffe985", beats: null }
  };
  const ELEM_CYCLE = ["fire", "ice", "wind", "earth", "thunder"];

  function getElemMult(atkElem, defElem) {
    const a = ELEMENTS[atkElem], d = ELEMENTS[defElem];
    if (!a || !d) return { mult: 1.0, state: "normal" };
    if (a.beats === d.id) return { mult: 1.50, state: "strong" };
    if (d.beats === a.id) return { mult: 0.60, state: "weak" };
    return { mult: 1.0, state: "normal" };
  }

  function elemBadgeHtml(elemId, extraText) {
    const e = ELEMENTS[elemId] || ELEMENTS.wind;
    return `<span class="elemBadge el-${e.id}">${e.ico}${e.name}${extraText || ""}</span>`;
  }

  function makeTree(tagA, tagB) {
    return [
      { id: "root", x: 50, y: 14, req: [], cost: 18, name: "本命覺醒", desc: "攻擊 +1", fx: { flatAtk: 1 } },
      { id: "b",    x: 26, y: 38, req: ["root"], cost: 28, name: tagA + "進階", desc: "攻速 +14%", fx: { spd: 0.14 } },
      { id: "c",    x: 74, y: 38, req: ["root"], cost: 28, name: tagB + "強化", desc: "暴擊 +8%", fx: { crit: 0.08 } },
      { id: "b1",   x: 15, y: 65, req: ["b"], cost: 40, name: "迅影連擊", desc: "攻速 +16%", fx: { spd: 0.16 } },
      { id: "b2",   x: 38, y: 65, req: ["b"], cost: 40, name: "帶兵協同", desc: "犬兵上班 +4秒", fx: { solLife: 4 } },
      { id: "c1",   x: 62, y: 65, req: ["c"], cost: 40, name: "剋屬精通", desc: "元素剋傷 +20%", fx: { elemBonus: 0.20 } },
      { id: "c2",   x: 85, y: 65, req: ["c"], cost: 40, name: "魔氣湧動", desc: "魔化增傷 +25%", fx: { demonDmg: 0.25 } },
      { id: "u1",   x: 26, y: 89, req: ["b1", "b2"], reqAny: true, cost: 65, name: "宗師極意", desc: "目標 +1・攻擊 +2", fx: { targets: 1, flatAtk: 2 } },
      { id: "u2",   x: 74, y: 89, req: ["c1", "c2"], reqAny: true, cost: 65, name: "修羅魔尊", desc: "魔化爆發再 +35%", fx: { demonDmg: 0.35 } }
    ];
  }

  // 犬村五大生活技能
  const LIFE_SKILLS = {
    smith:   { name: "打鐵鍛造", building: "forge",    tiers: ["打鐵學徒", "熟練鐵匠", "鑄兵大師", "神匠", "傳說鍛神"], bonusText: "提高史詩／傳說裝備鍛造率與隨機副詞條上限" },
    scholar: { name: "兵法研習", building: "academy",  tiers: ["書院書生", "奇策謀士", "定國國士", "臥龍宗師", "天算聖賢"], bonusText: "降低武將升等與天賦研習鮮肉消耗（最高 -25%）" },
    cook:    { name: "炭火廚藝", building: "bbq",      tiers: ["切菜小犬", "夜市烤串王", "御膳名廚", "中華食神", "和牛之神"], bonusText: "大幅提升烤肉產量與出征剋制便當威力" },
    drill:   { name: "軍營帶兵", building: "barracks", tiers: ["新兵什長", "鐵血教頭", "三軍統帥", "虎威大將", "犬國戰神"], bonusText: "解鎖並強化出征路面犬兵韌性與上班時間" },
    govern:  { name: "內政統御", building: "hall",     tiers: ["犬村里長", "一郡太守", "仁德丞相", "開國仁王", "千古犬帝"], bonusText: "解鎖 32×32 封地拓荒與全村建築產量加成" }
  };

  // 4 大裝備部位 + 豐富三國神兵 & 爆笑狗狗裝備（含固定主屬性 + 建議職業/元素標籤）
  const EQUIP_SLOTS = {
    weapon:  { id: "weapon",  name: "武器", ico: "🗡️" },
    armor:   { id: "armor",   name: "護甲", ico: "🛡️" },
    mount:   { id: "mount",   name: "坐騎", ico: "🐎" },
    trinket: { id: "trinket", name: "搞笑飾品", ico: "🦴" }
  };

  const EQUIP_TEMPLATES = [
    // 武器
    { id: "wpn_wood_stick", name: "啃一半木棍",   slot: "weapon",  ico: "🪵", rarity: "common", fixed: { atk: 1 },                  prefRoles: ["群攻","控場"], desc: "剛進村撿到的入門兵器" },
    { id: "wpn_iron_dao",   name: "玄鐵斬馬刀",   slot: "weapon",  ico: "🗡️", rarity: "common", fixed: { atk: 2 },                  prefRoles: ["群攻","破甲"], desc: "鍛造坊基礎出品，紮實耐砍" },
    { id: "wpn_silver_sp",  name: "龍膽亮銀槍",   slot: "weapon",  ico: "🔱", rarity: "rare",   fixed: { atk: 3, shieldBonus: 0.25 }, prefRoles: ["碎盾"], prefElem: "thunder", desc: "專捅水藍護盾，破盾爽感滿分" },
    { id: "wpn_frost_sp",   name: "霜狼寒鐵槍",   slot: "weapon",  ico: "❄️", rarity: "rare",   fixed: { atk: 3, bossBonus: 0.22 },   prefRoles: ["破甲"], prefElem: "ice", desc: "西涼寒鐵所鑄，專克重甲頭目" },
    { id: "wpn_bagua_fan",  name: "臥龍七星羽扇", slot: "weapon",  ico: "🪭", rarity: "epic",   fixed: { atk: 4, elemBonus: 0.22 },   prefRoles: ["法師","群攻"], prefElem: "thunder", desc: "羽扇輕搖，天雷滾滾" },
    { id: "wpn_flame_fan",  name: "赤壁業火扇",   slot: "weapon",  ico: "🔥", rarity: "epic",   fixed: { atk: 4, elemBonus: 0.25 },   prefRoles: ["群攻","法師"], prefElem: "fire", desc: "周瑜最愛，火燒連營專用" },
    { id: "wpn_guandao",    name: "青龍真焰偃月刀", slot: "weapon", ico: "🐉", rarity: "legend", fixed: { atk: 6, crit: 0.10 },        prefRoles: ["群攻"], prefElem: "wind", desc: "神匠極品！一刀青龍掃群敵" },
    { id: "wpn_halberd",    name: "方天無雙畫戟", slot: "weapon",  ico: "👹", rarity: "legend", fixed: { atk: 7, crit: 0.12 },        prefRoles: ["破甲"], prefElem: "fire", desc: "傳說鬼神兵器，貼地衝鋒無雙" },
    // 護甲
    { id: "arm_collar",     name: "真皮鉚釘項圈", slot: "armor",   ico: "📿", rarity: "common", fixed: { spd: 0.06 },                 prefRoles: ["碎盾","控場"], desc: "戴上去走路有風" },
    { id: "arm_cone",       name: "防舔恥辱頭套", slot: "armor",   ico: "📡", rarity: "rare",   fixed: { atk: 1, solLife: 3 },        prefRoles: ["控場","輔助"], isFunny: true, desc: "【搞笑】雖然很丟臉，但集中注意力防舔傷，小兵加班 +3秒！" },
    { id: "arm_frisbee",    name: "鈦合金飛盤盾", slot: "armor",   ico: "🥏", rarity: "epic",   fixed: { atk: 2, shieldBonus: 0.20 }, prefRoles: ["碎盾","群攻"], isFunny: true, desc: "【搞笑】平常拿來接，上戰場直接砸爆敵人藍盾" },
    { id: "arm_dragonmail", name: "黃金鎖子龍鱗甲", slot: "armor", ico: "🛡️", rarity: "legend", fixed: { atk: 3, critDmg: 0.25 },     prefRoles: ["群攻","破甲"], desc: "傳說重甲，威壓全場" },
    // 坐騎
    { id: "mnt_corgi_cart", name: "防滑小滑板車", slot: "mount",   ico: "🛹", rarity: "common", fixed: { spd: 0.08 },                 prefRoles: ["碎盾","破甲"], isFunny: true, desc: "【搞笑】短腿福音，攻速手感立刻變輕快" },
    { id: "mnt_roomba",     name: "暴走掃地機器人", slot: "mount", ico: "🤖", rarity: "rare",   fixed: { spd: 0.14, atk: 1 },         prefRoles: ["群攻","法師"], isFunny: true, desc: "【搞笑】踩在上面邊轉圈邊清怪，柯基呂布唯一天敵" },
    { id: "mnt_rockhorse",  name: "赤兔搖搖木馬", slot: "mount",   ico: "🎠", rarity: "epic",   fixed: { spd: 0.16, crit: 0.08 },     prefRoles: ["破甲","碎盾"], isFunny: true, desc: "【搞笑】別笑，搖起來照樣日行千里" },
    { id: "mnt_chitu",      name: "烈焰神駒・赤兔", slot: "mount", ico: "🐎", rarity: "legend", fixed: { spd: 0.22, atk: 2, crit: 0.08 }, prefRoles: ["群攻","破甲"], prefElem: "fire", desc: "人中呂布、馬中赤兔，頂級戰騎" },
    // 搞笑飾品
    { id: "trk_chicken",    name: "尖叫橡膠雞",   slot: "trinket", ico: "🐔", rarity: "common", fixed: { crit: 0.06 },                prefRoles: ["控場","群攻"], isFunny: true, desc: "【搞笑】每次暴擊都在敵人耳邊慘叫一聲" },
    { id: "trk_bone",       name: "超大潔牙骨",   slot: "trinket", ico: "🦴", rarity: "common", fixed: { atk: 1 },                    prefRoles: ["控場","破甲"], isFunny: true, desc: "【搞笑】咬力特訓專用，牙口好攻擊就高" },
    { id: "trk_wagyu",      name: "A5和牛抱枕",   slot: "trinket", ico: "🥩", rarity: "rare",   fixed: { atk: 1, elemBonus: 0.15 },   prefRoles: ["群攻","法師"], isFunny: true, desc: "【搞笑】抱著睡覺夢裡都在烤肉，元素增傷" },
    { id: "trk_leash",      name: "防爆衝金牽繩", slot: "trinket", ico: "⛓️", rarity: "rare",   fixed: { solLife: 4, spd: 0.06 },     prefRoles: ["輔助","控場"], isFunny: true, desc: "【搞笑】拉住撒手沒哈士奇的唯一聖物，犬兵上班+4秒" },
    { id: "trk_dryer",      name: "超強寵物吹水機", slot: "trinket", ico: "💨", rarity: "epic", fixed: { spd: 0.14, elemBonus: 0.18 }, prefRoles: ["法師","群攻"], prefElem: "wind", isFunny: true, desc: "【搞笑】吹澎灰貴賓捲毛兼吹飛敵軍" },
    { id: "trk_jadeseal",   name: "傳國玉璽肉印", slot: "trinket", ico: "💮", rarity: "legend", fixed: { atk: 2, crit: 0.10, critDmg: 0.20 }, prefRoles: ["輔助","法師","群攻"], desc: "蓋下去全軍士氣大振的傳國至寶" }
  ];

  // 隨機副詞條池（鍛造時依品質抽 1～2 條）
  const AFFIX_POOL = [
    { key: "atk",         label: "攻擊",   fmt: v => `+${v}`,                     min: 1, max: 3, isInt: true },
    { key: "spd",         label: "攻速",   fmt: v => `+${Math.round(v*100)}%`,    min: 0.05, max: 0.18 },
    { key: "crit",        label: "暴擊",   fmt: v => `+${Math.round(v*100)}%`,    min: 0.04, max: 0.14 },
    { key: "critDmg",     label: "暴傷",   fmt: v => `+${Math.round(v*100)}%`,    min: 0.12, max: 0.35 },
    { key: "elemBonus",   label: "剋屬傷", fmt: v => `+${Math.round(v*100)}%`,    min: 0.10, max: 0.28 },
    { key: "shieldBonus", label: "碎盾傷", fmt: v => `+${Math.round(v*100)}%`,    min: 0.12, max: 0.32 },
    { key: "bossBonus",   label: "打王傷", fmt: v => `+${Math.round(v*100)}%`,    min: 0.12, max: 0.30 },
    { key: "solLife",     label: "犬兵時長", fmt: v => `+${v}秒`,                 min: 2, max: 5, isInt: true }
  ];

  const LAND_TIERS = [
    { lv: 0, size: 12, min: 10, max: 22, costWood: 0,   label: "12×12 初期犬村" },
    { lv: 1, size: 18, min: 7,  max: 25, costWood: 55,  label: "18×18 繁榮大鎮" },
    { lv: 2, size: 24, min: 4,  max: 28, costWood: 110, label: "24×24 江南水鄉" },
    { lv: 3, size: 32, min: 0,  max: 32, costWood: 200, label: "32×32 無雙巨城" }
  ];

  // 武將基礎數值（攻擊力從 1~5 起步，徹底杜絕數字通膨！）
  const heroes = [
    { id: "guanyu",   name: "關羽",   breed: "灰貴賓",   fullName: "灰貴賓・關羽",   role: "群攻", elem: "wind",    lifeSkill: "smith",   cost: 55, atk: 3, cd: 1.05, crit: 0.15, critDmg: 1.6, range: 1.8, targets: 3, color: "#2ab57b", favBuilding: "forge",    isSupport: false, soldier: "重盾犬", rival: "lubu",     imgBattle: "assets/heroes/battle/shu/guanyu.png",   imgCasual: "assets/heroes/casual/guanyu_casual.png",   imgDemon: "assets/heroes/demon/guanyu_demon.png",   tree: makeTree("青龍疾風", "血月斬將") },
    { id: "zhangfei", name: "張飛",   breed: "柴犬",     fullName: "柴犬・張飛",     role: "控場", elem: "earth",   lifeSkill: "cook",    cost: 55, atk: 2, cd: 1.15, crit: 0.12, critDmg: 1.5, range: 1.6, targets: 3, stun: 0.30, color: "#d95232", favBuilding: "bbq",      isSupport: false, soldier: "重盾犬", rival: "machao",   imgBattle: "assets/heroes/battle/shu/zhangfei.png", imgCasual: "assets/heroes/casual/zhangfei_casual.png", imgDemon: "assets/heroes/demon/zhangfei_demon.png", tree: makeTree("長坂拒步", "狂柴裂地") },
    { id: "zhaoyun",  name: "趙雲",   breed: "金毛",     fullName: "黃金獵犬・趙雲", role: "碎盾", elem: "thunder", lifeSkill: "drill",   cost: 52, atk: 2, cd: 0.80, crit: 0.18, critDmg: 1.6, range: 1.9, targets: 2, color: "#3d9be8", favBuilding: "barracks", isSupport: false, soldier: "長槍犬", rival: "caocao",   imgBattle: "assets/heroes/battle/shu/zhaoyun.png",  imgCasual: "assets/heroes/casual/zhaoyun_casual.png",  imgDemon: "assets/heroes/demon/zhaoyun_demon.png",  tree: makeTree("七進連刺", "雷槍破盾") },
    { id: "machao",   name: "馬超",   breed: "哈士奇",   fullName: "哈士奇・馬超",   role: "破甲", elem: "ice",     lifeSkill: "drill",   cost: 60, atk: 4, cd: 1.08, crit: 0.20, critDmg: 1.7, range: 1.9, targets: 1, color: "#35bda1", favBuilding: "barracks", isSupport: false, soldier: "長槍犬", rival: "zhangfei", imgBattle: "assets/heroes/battle/shu/machao.png",   imgCasual: "assets/heroes/casual/machao_casual.png",   imgDemon: "assets/heroes/demon/machao_demon.png",   tree: makeTree("霜狼寒槍", "拆家破甲") },
    { id: "zhuge",    name: "諸葛亮", breed: "邊牧",     fullName: "邊牧・諸葛亮",   role: "法師", elem: "thunder", lifeSkill: "scholar", cost: 65, atk: 3, cd: 1.25, crit: 0.14, critDmg: 1.6, range: 2.6, targets: 3, color: "#4e7bf2", favBuilding: "academy",  isSupport: false, soldier: "弓箭犬", rival: "zhouyu",   imgBattle: "assets/heroes/battle/shu/zhuge.png",    imgCasual: "assets/heroes/casual/zhuge_casual.png",    imgDemon: "assets/heroes/demon/zhuge_demon.png",    tree: makeTree("八卦神算", "九天驚雷") },
    { id: "zhouyu",   name: "周瑜",   breed: "狐狸犬",   fullName: "狐狸犬・周瑜",   role: "群攻", elem: "fire",    lifeSkill: "scholar", cost: 62, atk: 3, cd: 1.10, crit: 0.16, critDmg: 1.6, range: 2.4, targets: 3, color: "#eb5a2e", favBuilding: "academy",  isSupport: false, soldier: "弓箭犬", rival: "zhuge",    imgBattle: "assets/heroes/battle/wu/zhouyu.png",    imgCasual: "assets/heroes/casual/zhouyu_casual.png",   imgDemon: "assets/heroes/demon/zhouyu_demon.png",   tree: makeTree("赤壁連營", "業火焚城") },
    { id: "huangzhong", name: "黃忠", breed: "雪納瑞",   fullName: "雪納瑞・黃忠",   role: "對空", elem: "earth",   lifeSkill: "drill",   cost: 58, atk: 3, cd: 0.98, crit: 0.24, critDmg: 1.8, range: 2.7, targets: 1, color: "#c9972e", favBuilding: "barracks", isSupport: false, soldier: "弓箭犬", rival: "caocao",   imgBattle: "assets/heroes/battle/shu/huangzhong.png", imgCasual: "assets/heroes/casual/huangzhong_casual.png", imgDemon: "assets/heroes/demon/huangzhong_demon.png", tree: makeTree("百步穿楊", "定軍煞箭") },
    { id: "lubu",     name: "呂布",   breed: "柯基",     fullName: "柯基鬼神・呂布", role: "破甲", elem: "fire",    lifeSkill: "smith",   cost: 88, atk: 5, cd: 0.95, crit: 0.25, critDmg: 1.8, range: 2.0, targets: 2, color: "#e83558", favBuilding: "forge",    isSupport: false, soldier: "長槍犬", rival: "guanyu",   imgBattle: "assets/heroes/battle/neutral/lubu.png", imgCasual: "assets/heroes/casual/lubu_casual.png",     imgDemon: "assets/heroes/demon/lubu_demon.png",     tree: makeTree("貼地衝鋒", "無雙修羅") },
    { id: "liubei",   name: "劉備",   breed: "薩摩耶",   fullName: "薩摩耶・劉備",   role: "輔助", elem: "light",   lifeSkill: "govern",  cost: 50, atk: 0, cd: 4.0,  crit: 0,    critDmg: 1.5, range: 0,   targets: 0, color: "#e8ad38", favBuilding: "hall",     isSupport: true,  soldier: "便當醫療犬", rival: null,   imgBattle: "assets/heroes/battle/shu/liubei.png",   imgCasual: "assets/heroes/casual/liubei_casual.png",   imgDemon: "assets/heroes/demon/liubei_demon.png",   tree: makeTree("仁德便當", "微笑債主") },
    { id: "caocao",   name: "曹操",   breed: "杜賓",     fullName: "杜賓・曹操",     role: "輔助", elem: "thunder", lifeSkill: "govern",  cost: 52, atk: 0, cd: 4.2,  crit: 0,    critDmg: 1.5, range: 0,   targets: 0, color: "#4d78db", favBuilding: "hall",     isSupport: true,  soldier: "督戰搖旗犬", rival: "zhaoyun",imgBattle: "assets/heroes/battle/wei/caocao.png",   imgCasual: "assets/heroes/casual/caocao_casual.png",   imgDemon: "assets/heroes/demon/caocao_demon.png",   tree: makeTree("虎豹督戰", "奸雄暴掠") }
  ];

  const buildings = [
    { id: "hall",     name: "主公府",     ico: "🏯", w: 3, h: 3, wood: 30, meat: 10, resKey: "wood", rate: 10, color: "#d69e36", lifeSkill: "govern",  actionLabel: "拓荒／軍功", img: "assets/village/buildings/bldg_mansion.png",  desc: "3×3 封地核心：拓荒至 32×32 ＋ 敗戰軍功章兌換破關補強" },
    { id: "forge",    name: "百煉鍛造坊", ico: "⚒️", w: 2, h: 2, wood: 20, meat: 10, resKey: "iron", rate: 8,  color: "#7f8f9e", lifeSkill: "smith",   actionLabel: "打鐵煉裝",   img: "",                                           desc: "2×2 隨機打造4部位神兵＆搞笑裝（固定＋隨機詞條，同名可對比留拆）" },
    { id: "academy",  name: "觀星演武院", ico: "🔭", w: 2, h: 2, wood: 22, meat: 14, resKey: "wood", rate: 7,  color: "#7f5ce6", lifeSkill: "scholar", actionLabel: "培養／天賦", img: "",                                           desc: "2×2 武將全屬性檢視、4槽配裝與建議、一鍵穿裝、9節點天賦樹" },
    { id: "bbq",      name: "鮮肉烤坊",   ico: "🍖", w: 3, h: 3, wood: 25, meat: 0,  resKey: "meat", rate: 14, color: "#d95b38", lifeSkill: "cook",    actionLabel: "剋屬便當",   img: "assets/village/buildings/bldg_bbq.png",      desc: "3×3 產烤鮮肉＋烹調指定元素剋制便當（對付卡關屬性超好用）" },
    { id: "barracks", name: "護國兵營",   ico: "⛺", w: 3, h: 3, wood: 32, meat: 14, resKey: "iron", rate: 8,  color: "#3d8cc4", lifeSkill: "drill",   actionLabel: "解鎖犬兵",   img: "assets/village/buildings/bldg_barracks.png", desc: "3×3 蓋好後出征才會派路面犬兵助戰！升級延長小兵上班秒數" },
    { id: "kennel",   name: "豪華狗窩",   ico: "🏠", w: 2, h: 2, wood: 16, meat: 8,  resKey: "meat", rate: 6,  color: "#5ba668", lifeSkill: null,      actionLabel: "毛球兌換",   img: "",                                           desc: "2×2 深夜休息與毛球換資源" }
  ];

  // 20 波慢節奏波次產生器（攻擊從1起跳，第1波HP~14，第20波魔王HP~440，節奏平緩有策略性！）
  function build20Waves(elemOrder, scale) {
    const out = [];
    for (let w = 1; w <= 20; w++) {
      const elem = elemOrder[(w - 1) % elemOrder.length];
      const isBoss = w === 20;
      const isElite = w === 5 || w === 10 || w === 15;
      const count = isBoss ? 1 : (isElite ? 7 + Math.floor(w * 0.35) : 5 + Math.floor(w * 0.55));
      const baseHp = Math.round((11 + w * 4.4 + (w * w) * 0.36) * scale);
      const shield = (w >= 4 && (w % 3 === 1 || isElite || isBoss)) ? Math.round(baseHp * (isBoss ? 0.65 : (isElite ? 0.55 : 0.45))) : 0;
      const armor = (w >= 6 && (w % 4 === 2 || isElite || isBoss)) ? 0.32 : 0;
      const flying = (w >= 7 && w % 5 === 3);
      out.push({
        wave: w, elem, count, isBoss, isElite,
        hp: isBoss ? Math.round(baseHp * 3.8) : (isElite ? Math.round(baseHp * 1.38) : baseHp),
        shield, armor, flying,
        speed: isBoss ? 0.45 : (flying ? 0.78 : 0.62), // 依 v0.1.4 實測精調，每波約 20~35s 節奏最耐玩
        spawnGap: isBoss ? 1.5 : Math.max(0.68, 1.15 - w * 0.02),
        goldPerKill: isBoss ? 55 : (isElite ? 13 : 8)
      });
    }
    return out;
  }

  const stages = [
    {
      id: "bamboo_1", name: "第一章・竹林青石陣", shortName: "竹林 7×12",
      diffLabel: "入門 20 波 · 7×12 滿版棋盤",
      cols: 7, rows: 12,
      rewards: { w5: { wood: 18, meat: 15, iron: 8 }, w10: { wood: 26, meat: 22, iron: 12 }, w15: { wood: 35, meat: 28, iron: 16 }, w20: { wood: 55, meat: 45, iron: 24 } },
      // 7×12 零重疊對稱迴廊（28 路格・56 高台格，每條折返道路皆由完整高台隔開！）
      path: [
        [3,0],[3,1],[2,1],[1,1],
        [1,2],[1,3],[2,3],[3,3],[4,3],[5,3],
        [5,4],[5,5],[4,5],[3,5],[2,5],[1,5],
        [1,6],[1,7],[2,7],[3,7],[4,7],[5,7],
        [5,8],[5,9],[4,9],[3,9],[3,10],[3,11]
      ],
      waves: build20Waves(["earth", "ice", "wind", "thunder", "fire"], 1.06),
      introStory: {
        title: "序章・桃園大拆家",
        img: "assets/story/prologue_meteor.jpg",
        lines: [
          { spk: "旁白（說書犬）", txt: "黃昏的桃園犬村飄著烤肉香——突然一顆紫黑魔氣罐頭從天砸翻烤爐，五元素黃巾妖獸傾巢而出！" },
          { spk: "灰貴賓・關羽", txt: "鼠輩還分五行屬性？看清楚上方【🔥→❄️→🌪️→🪨→⚡】相剋環，剋屬打下去痛 1.5 倍！" },
          { spk: "薩摩耶・劉備", txt: "主公，全軍初始還沒蓋兵營所以場上乾淨無小兵；點空高台招將、下方中軍帥帳放輔助，一起撐過 20 波帶木材回家！" }
        ],
        cta: "⚔️ 拔刀開戰！"
      },
      winStory: {
        title: "第一章凱旋・重建犬村",
        img: "assets/heroes/casual/guanyu_casual.png",
        lines: [
          { spk: "柴犬・張飛", txt: "20 波全清！帶回來的木材夠在犬村自由選位蓋【⛺護國兵營】跟【⚒️百煉鍛造坊】了！" },
          { spk: "邊牧・諸葛亮", txt: "下一章〈桃園雙橋大陣〉是 8×13 寬闊戰場，先回犬村打幾把神兵、配好搞笑裝備再出征吧！" }
        ],
        cta: "🏡 回犬村建房煉兵"
      }
    },
    {
      id: "peach_2", name: "第二章・桃園雙橋大陣", shortName: "雙橋 8×13",
      diffLabel: "進階 20 波 · 8×13 大棋盤",
      cols: 8, rows: 13,
      rewards: { w5: { wood: 26, meat: 20, iron: 12 }, w10: { wood: 38, meat: 30, iron: 18 }, w15: { wood: 50, meat: 40, iron: 24 }, w20: { wood: 80, meat: 65, iron: 36 } },
      // 8×13 零重疊大棋盤（38 路格・66 高台格，絕無相鄰併排路塊！）
      path: [
        [3,0],[3,1],[2,1],[1,1],
        [1,2],[1,3],[2,3],[3,3],[4,3],[5,3],[6,3],
        [6,4],[6,5],[5,5],[4,5],[3,5],[2,5],[1,5],
        [1,6],[1,7],[2,7],[3,7],[4,7],[5,7],[6,7],
        [6,8],[6,9],[5,9],[4,9],[3,9],[2,9],[1,9],
        [1,10],[1,11],[2,11],[3,11],[4,11],[4,12]
      ],
      waves: build20Waves(["ice", "fire", "earth", "wind", "thunder"], 1.46),
      introStory: {
        title: "第二章・雙橋會師",
        img: "assets/heroes/demon/lubu_demon.png",
        lines: [
          { spk: "杜賓・曹操", txt: "8×13 雙橋大陣高台充裕，不限招幾隻、想配全明星還是複製人大軍都隨主公，但小心屬性被剋會刮痧！" },
          { spk: "柯基鬼神・呂布", txt: "前頭冰霜巨龜盾硬得很，記得帶碎盾雷槍跟火系大將一起上！" }
        ],
        cta: "🔥 全軍出擊！"
      },
      winStory: {
        title: "第二章凱旋・解鎖無盡魔潮",
        img: "assets/story/prologue_meteor.jpg",
        lines: [
          { spk: "黃金獵犬・趙雲", txt: "雙橋大捷！犬村已可拓荒至 32×32 巨城，終局無盡魔潮與鬼神試煉即將開啟！" }
        ],
        cta: "🏡 凱旋回村"
      }
    }
  ];

  const ENCYCLOPEDIA = [
    { cat: "屬性相剋", name: "🔥→❄️→🌪️→🪨→⚡→🔥", desc: "單循環五行相剋：剋制造成 1.50× 暴痛傷害、被剋僅 0.60×（灰字刮痧）。戰場上方常駐相剋環與本波／下波屬性預告。" },
    { cat: "精簡數值", name: "📐 攻擊從 1 起跳", desc: "全軍攻擊力從 1～5 精緻起步，裝備加 +1～+7，徹底杜絕後期膨脹到幾億幾aa 的無感數字。" },
    { cat: "自由布陣", name: "⚔️ 無限彈性不鎖人", desc: "不限制同名武將數量、也不鎖出戰名單，想玩百花齊放或複製人軍團都行，靠屬性相剋與職責搭配決勝。" },
    { cat: "兵營規則", name: "⛺ 蓋兵營才派下班小兵", desc: "開局乾淨無小兵！在犬村蓋好【⛺護國兵營】後，出征每將限派 1 隻犬兵（重盾只擋 1 隻），時間到沿路走回帥門下班。" },
    { cat: "裝備鍛造", name: "⚒️ 固定＋隨機詞條 & 搞笑裝", desc: "鍛造坊隨機打造 4 大部位（武器／護甲／坐騎／搞笑飾品），含固定主屬性與隨機副詞條；做出同名裝會跳新舊比較，自己決定留或拆。" },
    { cat: "防卡關", name: "🎖️ 里程碑獎勵 ＋ 敗戰軍功章", desc: "每撐過第 5/10/15/20 波即時結算物資；滿 3 波戰敗送【軍功章】與戰術診斷，可到主公府換剋屬便當與鍛造券精準破關，不用苦農。" },
    { cat: "終局走向", name: "🌀 20 波後的終局藍圖", desc: "① 無盡魔潮（第 21 波起無限挑戰）；② 週替換鬼神詞綴試煉；③ 雙人合作＆雙人 PK 公平數值壓縮排位賽。" },
    { cat: "系統", name: "📲 Chrome 下載與自動更新", desc: "支援 Chrome 瀏覽器原生下載／安裝為獨立 App（Q 版犬關羽捷徑圖示），並自動檢查 version.json 提示熱更新；獨立存檔 shinDog_v1_save 絕不動舊版。" }
  ];

  return {
    version, storageKey, ELEMENTS, ELEM_CYCLE, getElemMult, elemBadgeHtml,
    LIFE_SKILLS, EQUIP_SLOTS, EQUIP_TEMPLATES, AFFIX_POOL, LAND_TIERS,
    heroes, buildings, stages, ENCYCLOPEDIA
  };
})();
