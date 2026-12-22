window.SHIN_DATA = (function () {
  const version = "v0.1.3";
  const storageKey = "shinDog_v1_save";

  function makeTree(tagA, tagB) {
    return [
      { id: "root", x: 50, y: 14, req: [], cost: 20, name: "本命覺醒", desc: "攻擊 +14%", fx: { dmg: 0.14 } },
      { id: "b",    x: 26, y: 38, req: ["root"], cost: 30, name: tagA + "進階", desc: "攻速 +16%", fx: { spd: 0.16 } },
      { id: "c",    x: 74, y: 38, req: ["root"], cost: 30, name: tagB + "強化", desc: "暴擊 +10%", fx: { crit: 0.10 } },
      { id: "b1",   x: 15, y: 65, req: ["b"], cost: 45, name: "迅影連擊", desc: "攻速 +18%", fx: { spd: 0.18 } },
      { id: "b2",   x: 38, y: 65, req: ["b"], cost: 45, name: "帶兵協同", desc: "犬兵下班 +4秒", fx: { solLife: 4 } },
      { id: "c1",   x: 62, y: 65, req: ["c"], cost: 45, name: "元素連鎖", desc: "屬性傷 +25%", fx: { dmg: 0.25 } },
      { id: "c2",   x: 85, y: 65, req: ["c"], cost: 45, name: "魔氣湧動", desc: "魔化增傷 +30%", fx: { demonDmg: 0.30 } },
      { id: "u1",   x: 26, y: 89, req: ["b1", "b2"], reqAny: true, cost: 70, name: "宗師極意", desc: "目標 +1・攻 +20%", fx: { targets: 1, dmg: 0.20 } },
      { id: "u2",   x: 74, y: 89, req: ["c1", "c2"], reqAny: true, cost: 70, name: "修羅魔尊", desc: "魔化爆發 +40%", fx: { demonDmg: 0.40 } }
    ];
  }

  // 犬村生活技能系統（隨熟練度進階，直接影響打鐵神兵品質、培養折扣、小兵強度與拓荒）
  const LIFE_SKILLS = {
    smith:   { name: "打鐵鍛造", building: "forge",    tiers: ["打鐵學徒", "熟練鐵匠", "鑄兵大師", "神匠", "傳說鍛神"], bonusText: "提高史詩／傳說神兵鍛造機率與基礎攻擊" },
    scholar: { name: "兵法研習", building: "academy",  tiers: ["書院書生", "奇策謀士", "定國國士", "臥龍宗師", "天算聖賢"], bonusText: "降低武將升等與天賦研習鮮肉消耗（最高 -25%）" },
    cook:    { name: "炭火廚藝", building: "bbq",      tiers: ["切菜小犬", "夜市烤串王", "御膳名廚", "中華食神", "和牛之神"], bonusText: "大幅提升烤肉產量，烹調高階出征便當 Buff" },
    drill:   { name: "軍營帶兵", building: "barracks", tiers: ["新兵什長", "鐵血教頭", "三軍統帥", "虎威大將", "犬國戰神"], bonusText: "強化出征路面小兵上限時間與阻擋韌性" },
    govern:  { name: "內政統御", building: "hall",     tiers: ["犬村里長", "一郡太守", "仁德丞相", "開國仁王", "千古犬帝"], bonusText: "解鎖 32×32 封地拓荒與全村產出加成" }
  };

  // 可鍛造神兵池（依鐵匠生活技能等級解鎖更高品質機率）
  const WEAPON_TEMPLATES = [
    { id: "wpn_iron_blade",  name: "玄鐵斬刀", ico: "🗡️", rarity: "common", atk: 8,  crit: 0.02, desc: "紮實耐砍的制式犬國兵刃" },
    { id: "wpn_wind_spear",  name: "疾風亮銀槍", ico: "🔱", rarity: "rare",   atk: 15, crit: 0.05, desc: "長柄破盾利器，攻速手感極佳" },
    { id: "wpn_frost_lance", name: "霜狼寒鐵槍", ico: "❄️", rarity: "rare",   atk: 17, crit: 0.04, desc: "西涼寒鐵所鑄，專克重甲" },
    { id: "wpn_bagua_fan",   name: "臥龍七星扇", ico: "🪭", rarity: "epic",   atk: 24, crit: 0.08, desc: "雷火元素增幅，軍師神器" },
    { id: "wpn_serpent",     name: "丈八赤焰矛", ico: "🔥", rarity: "epic",   atk: 26, crit: 0.07, desc: "張飛最愛重矛，震懾四方" },
    { id: "wpn_guandao",     name: "青龍真焰偃月刀", ico: "🐉", rarity: "legend", atk: 38, crit: 0.14, desc: "神匠極品！刀氣橫掃全場" },
    { id: "wpn_halberd",     name: "方天無雙畫戟", ico: "👹", rarity: "legend", atk: 44, crit: 0.16, desc: "傳說鬼神兵器，破甲無雙" }
  ];

  // 32×32 封地拓荒階梯（從中央 12×12 逐步開到完整 32×32）
  const LAND_TIERS = [
    { lv: 0, size: 12, min: 10, max: 22, costWood: 0,   label: "12×12 初期犬村" },
    { lv: 1, size: 18, min: 7,  max: 25, costWood: 60,  label: "18×18 繁榮大鎮" },
    { lv: 2, size: 24, min: 4,  max: 28, costWood: 120, label: "24×24 江南水鄉" },
    { lv: 3, size: 32, min: 0,  max: 32, costWood: 220, label: "32×32 無雙巨城" }
  ];

  const heroes = [
    { id: "guanyu", name: "關羽", breed: "灰貴賓", fullName: "灰貴賓・關羽", role: "群攻", elem: "🌪️風", lifeSkill: "smith", cost: 80, dmg: 48, cd: 0.98, range: 1.75, targets: 4, color: "#2ab57b", favBuilding: "forge", isSupport: false, soldier: "重盾犬", rival: "lubu", imgBattle: "assets/heroes/battle/shu/guanyu.png", imgCasual: "assets/heroes/casual/guanyu_casual.png", imgDemon: "assets/heroes/demon/guanyu_demon.png", tree: makeTree("青龍疾風", "血月斬將") },
    { id: "zhangfei", name: "張飛", breed: "柴犬", fullName: "柴犬・張飛", role: "控場", elem: "🪨岩", lifeSkill: "cook", cost: 82, dmg: 42, cd: 1.18, range: 1.55, targets: 3, stun: 0.32, color: "#d95232", favBuilding: "bbq", isSupport: false, soldier: "重盾犬", rival: "machao", imgBattle: "assets/heroes/battle/shu/zhangfei.png", imgCasual: "assets/heroes/casual/zhangfei_casual.png", imgDemon: "assets/heroes/demon/zhangfei_demon.png", tree: makeTree("長坂拒步", "狂柴裂地") },
    { id: "zhaoyun", name: "趙雲", breed: "金毛", fullName: "黃金獵犬・趙雲", role: "碎盾", elem: "⚡雷", lifeSkill: "drill", cost: 78, dmg: 44, cd: 0.82, range: 1.85, targets: 2, color: "#3d9be8", favBuilding: "barracks", isSupport: false, soldier: "長槍犬", rival: "caocao", imgBattle: "assets/heroes/battle/shu/zhaoyun.png", imgCasual: "assets/heroes/casual/zhaoyun_casual.png", imgDemon: "assets/heroes/demon/zhaoyun_demon.png", tree: makeTree("七進連刺", "雷槍破盾") },
    { id: "machao", name: "馬超", breed: "哈士奇", fullName: "哈士奇・馬超", role: "破甲", elem: "❄️冰", lifeSkill: "drill", cost: 86, dmg: 58, cd: 1.05, range: 1.85, targets: 1, color: "#35bda1", favBuilding: "barracks", isSupport: false, soldier: "長槍犬", rival: "zhangfei", imgBattle: "assets/heroes/battle/shu/machao.png", imgCasual: "assets/heroes/casual/machao_casual.png", imgDemon: "assets/heroes/demon/machao_demon.png", tree: makeTree("霜狼寒槍", "拆家破甲") },
    { id: "zhuge", name: "諸葛亮", breed: "邊牧", fullName: "邊牧・諸葛亮", role: "法師", elem: "⚡雷", lifeSkill: "scholar", cost: 92, dmg: 48, cd: 1.24, range: 2.65, targets: 3, color: "#4e7bf2", favBuilding: "academy", isSupport: false, soldier: "弓箭犬", rival: "zhouyu", imgBattle: "assets/heroes/battle/shu/zhuge.png", imgCasual: "assets/heroes/casual/zhuge_casual.png", imgDemon: "assets/heroes/demon/zhuge_demon.png", tree: makeTree("八卦神算", "九天驚雷") },
    { id: "zhouyu", name: "周瑜", breed: "狐狸犬", fullName: "狐狸犬・周瑜", role: "群攻", elem: "🔥火", lifeSkill: "scholar", cost: 88, dmg: 46, cd: 1.08, range: 2.45, targets: 3, color: "#eb5a2e", favBuilding: "academy", isSupport: false, soldier: "弓箭犬", rival: "zhuge", imgBattle: "assets/heroes/battle/wu/zhouyu.png", imgCasual: "assets/heroes/casual/zhouyu_casual.png", imgDemon: "assets/heroes/demon/zhouyu_demon.png", tree: makeTree("赤壁連營", "業火焚城") },
    { id: "lubu", name: "呂布", breed: "柯基", fullName: "柯基鬼神・呂布", role: "破甲", elem: "🔥火", lifeSkill: "smith", cost: 120, dmg: 76, cd: 0.92, range: 1.9, targets: 2, color: "#e83558", favBuilding: "forge", isSupport: false, soldier: "長槍犬", rival: "guanyu", imgBattle: "assets/heroes/battle/neutral/lubu.png", imgCasual: "assets/heroes/casual/lubu_casual.png", imgDemon: "assets/heroes/demon/lubu_demon.png", tree: makeTree("貼地衝鋒", "無雙修羅") },
    { id: "liubei", name: "劉備", breed: "薩摩耶", fullName: "薩摩耶・劉備", role: "輔助", elem: "✨仁", lifeSkill: "govern", cost: 70, dmg: 0, cd: 4.0, range: 0, targets: 0, color: "#e8ad38", favBuilding: "hall", isSupport: true, soldier: "便當醫療犬", rival: null, imgBattle: "assets/heroes/battle/shu/liubei.png", imgCasual: "assets/heroes/casual/liubei_casual.png", imgDemon: "assets/heroes/demon/liubei_demon.png", tree: makeTree("仁德便當", "微笑債主") },
    { id: "caocao", name: "曹操", breed: "杜賓", fullName: "杜賓・曹操", role: "輔助", elem: "⚡霸", lifeSkill: "govern", cost: 72, dmg: 0, cd: 4.2, range: 0, targets: 0, color: "#4d78db", favBuilding: "hall", isSupport: true, soldier: "督戰搖旗犬", rival: "zhaoyun", imgBattle: "assets/heroes/battle/wei/caocao.png", imgCasual: "assets/heroes/casual/caocao_casual.png", imgDemon: "assets/heroes/demon/caocao_demon.png", tree: makeTree("虎豹督戰", "奸雄暴掠") }
  ];

  // 每棟建築綁定對應養成功能與生活技能（點村中建築直接開啟！）
  const buildings = [
    { id: "hall",     name: "主公府",     ico: "🏯", w: 3, h: 3, wood: 30, meat: 10, resKey: "wood", rate: 10, color: "#d69e36", lifeSkill: "govern",  actionLabel: "拓荒／編隊", img: "assets/village/buildings/bldg_mansion.png", desc: "3×3 封地核心：解鎖 32×32 拓荒與管理出征編隊" },
    { id: "forge",    name: "百煉鍛造坊", ico: "⚒️", w: 2, h: 2, wood: 20, meat: 10, resKey: "iron", rate: 8,  color: "#7f8f9e", lifeSkill: "smith",   actionLabel: "打鐵煉神兵", img: "", desc: "2×2 打鐵煉武器、裝備強化升星！工匠熟練度越高越容易出神兵" },
    { id: "academy",  name: "觀星演武院", ico: "🔭", w: 2, h: 2, wood: 22, meat: 14, resKey: "wood", rate: 7,  color: "#7f5ce6", lifeSkill: "scholar", actionLabel: "養將／天賦樹", img: "", desc: "2×2 武將升等養成＋9 節點真天賦樹！宗師駐守享鮮肉折扣" },
    { id: "bbq",      name: "鮮肉烤坊",   ico: "🍖", w: 3, h: 3, wood: 25, meat: 0,  resKey: "meat", rate: 14, color: "#d95b38", lifeSkill: "cook",    actionLabel: "煮出征便當", img: "assets/village/buildings/bldg_bbq.png", desc: "3×3 產烤鮮肉＋烹調出征和牛便當（下場戰鬥全軍增傷）" },
    { id: "barracks", name: "護國兵營",   ico: "⛺", w: 3, h: 3, wood: 32, meat: 14, resKey: "iron", rate: 8,  color: "#3d8cc4", lifeSkill: "drill",   actionLabel: "操練犬兵",   img: "assets/village/buildings/bldg_barracks.png", desc: "3×3 強化出征路面犬兵與上班秒數" },
    { id: "kennel",   name: "豪華狗窩",   ico: "🏠", w: 2, h: 2, wood: 16, meat: 8,  resKey: "meat", rate: 6,  color: "#5ba668", lifeSkill: null,      actionLabel: "毛球兌換",   img: "", desc: "2×2 深夜休息與將打架掉的 🐾毛球換成鮮肉玄鐵" }
  ];

  // 關卡（每關獨立棋盤尺寸：第一章 7×10 精銳上手，第二章 8×12 大陣可擺爆多武將！並強制連接戰前＆戰後故事）
  const stages = [
    {
      id: "bamboo_1", name: "第一章・竹林青石陣", shortName: "竹林 7×10",
      wood: 45, meat: 35, iron: 16,
      cols: 7, rows: 10,
      path: [
        [3,0],[3,1],[2,1],[1,1],[1,2],[1,3],[2,3],[3,3],[4,3],[5,3],
        [5,4],[5,5],[4,5],[3,5],[2,5],[1,5],[1,6],[1,7],[2,7],[3,7],[4,7],[5,7],[5,8],[4,8],[3,8],[3,9]
      ],
      waves: [6, 9, 12, 15],
      introStory: {
        title: "序章・桃園大拆家",
        img: "assets/story/prologue_meteor.jpg",
        lines: [
          { spk: "旁白（說書犬）", txt: "黃昏的桃園犬村正飄著烤肉香——突然一顆冒著紫黑魔氣的過期罐頭從天而降，砸翻烤爐、引來滿山黃巾鼠軍！" },
          { spk: "灰貴賓・關羽", txt: "大膽鼠輩！敢把黑霧噴到關某剛吹澎的捲毛上？兄弟們站上青石高台，一刀把他們通通掃出去！" },
          { spk: "薩摩耶・劉備", txt: "主公，點任意隆起高台即可原地招將！我在下方帥帳支援大家，贏了就能帶木材回犬村重建家園！" }
        ],
        cta: "⚔️ 拔刀開戰！"
      },
      winStory: {
        title: "第一章凱旋・爐火重燃",
        img: "assets/heroes/casual/guanyu_casual.png",
        lines: [
          { spk: "柴犬・張飛", txt: "哈哈！這批木材夠把百煉鍛造坊跟烤坊都修好了！快回犬村讓二哥開爐打鐵煉神兵！" },
          { spk: "邊牧・諸葛亮", txt: "不過前哨回報，桃園雙橋那邊聚集了更多重甲妖獸，而且戰場足足有 8×12 那麼大——先回村練功鍛兵再出征吧！" }
        ],
        cta: "🏡 回犬村建房煉兵"
      }
    },
    {
      id: "peach_2", name: "第二章・桃園雙橋大陣", shortName: "雙橋 8×12",
      wood: 70, meat: 55, iron: 26,
      cols: 8, rows: 12,
      path: [
        [1,0],[1,1],[1,2],[2,2],[3,2],[4,2],[5,2],[6,2],
        [6,3],[6,4],[5,4],[4,4],[3,4],[2,4],[1,4],
        [1,5],[1,6],[1,7],[2,7],[3,7],[4,7],[5,7],[6,7],
        [6,8],[6,9],[5,9],[4,9],[3,9],[3,10],[3,11]
      ],
      waves: [8, 12, 16, 20],
      introStory: {
        title: "第二章・雙橋會師",
        img: "assets/heroes/demon/lubu_demon.png",
        lines: [
          { spk: "杜賓・曹操", txt: "哼，這片 8×12 的雙橋大棋盤高台位置多得很——正好讓主公多招幾隻同名大將擺滿火網！" },
          { spk: "柯基鬼神・呂布", txt: "聽說對面那頭巨熊王藏了頂級和牛？別攔著本將軍，今天連魔化一起開下去！" }
        ],
        cta: "🔥 全軍出擊！"
      },
      winStory: {
        title: "第二章凱旋・犬村大拓荒",
        img: "assets/story/prologue_meteor.jpg",
        lines: [
          { spk: "黃金獵犬・趙雲", txt: "雙橋防線大獲全勝！帶回來的木材足夠去主公府擴建 32×32 大封地了！" }
        ],
        cta: "🏡 凱旋回村"
      }
    }
  ];

  // 百科總典（收錄於「⚙️ 設定 → 📖 百科」）
  const ENCYCLOPEDIA = [
    { cat: "核心循環", name: "⚔️ 出征 × 🏡 犬村", desc: "先看戰前劇情直接開打出征，贏回木材／鮮肉／玄鐵回犬村蓋房、打鐵煉神兵、點天賦與升等武將，變強再推下一章。" },
    { cat: "核心循環", name: "📐 棋盤尺寸規劃", desc: "初期關卡採 7×10（手機拇指最舒適），大型會戰採 8×12（超過 60 個高台格，可大量重複召喚多名武將）；雙人合作／PK 維持雙 7×10 對稱盤。" },
    { cat: "戰鬥職責", name: "⚔️ 群攻（原清海）", desc: "大範圍橫掃無甲輕怪海（灰貴賓・關羽、狐狸犬・周瑜）。" },
    { cat: "戰鬥職責", name: "💎 碎盾 ／ 🛡️ 破甲 ／ 💫 控場 ／ 🔮 法師", desc: "碎盾對水藍盾 2.2x 傷害（趙雲）；破甲專克重甲頭目（馬超、呂布）；控場震暈（張飛）；法師元素範圍（諸葛亮）。" },
    { cat: "戰場空間", name: "👑 帥帳輔助席 ＆ ⛺ 下班犬兵", desc: "底部 3 格金邊帥帳專放劉備／曹操（不佔高台位），定時派後勤巡邏犬；每位高台武將限招 1 隻犬兵（重盾只擋 1 隻），時間到沿原路走回帥門下班。" },
    { cat: "犬村養成", name: "⚒️ 生活技能（打鐵神匠等）", desc: "武將駐守建築會累積生活技能熟練度：百煉鍛造坊（學徒→神匠→鍛神，提高傳說神兵機率）、觀星演武院（養將與 9 節點天賦樹打折）、烤坊（出征便當 Buff）、兵營（強化小兵）、主公府（32×32 拓荒）。" },
    { cat: "犬村生態", name: "🌗 32×32 封地與日夜打架", desc: "從中央 12×12 逐步拓荒到 32×32（1,024 格），建築 Lv.1 即鎖定最終格數不擠鄰居；現實 6 分鐘＝1 天，有歷史恩怨或魔化餘韻的狗狹路相逢會開打掉毛球。" },
    { cat: "系統", name: "🔋 省電與隔離存檔", desc: "切至背景自動暫停運算省電，設定內可開 30fps 省電模式；存檔使用獨立鍵 shinDog_v1_save，與舊版《犬國無雙》徹底隔離。" }
  ];

  return { version, storageKey, LIFE_SKILLS, WEAPON_TEMPLATES, LAND_TIERS, heroes, buildings, stages, ENCYCLOPEDIA };
})();
