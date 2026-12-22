window.SHIN_DATA = (function () {
  const version = "v0.1.2";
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
      { id: "u2",   x: 74, y: 89, req: ["c1", "c2"], reqAny: true, cost: 70, name: "修羅魔尊", desc: "魔化爆發再 +40%", fx: { demonDmg: 0.40 } }
    ];
  }

  const heroes = [
    { id: "guanyu", name: "關羽", breed: "灰貴賓", fullName: "灰貴賓・關羽", role: "群攻", elem: "🌪️風", cost: 80, dmg: 48, cd: 0.98, range: 1.75, targets: 4, color: "#2ab57b", favBuilding: "forge", isSupport: false, soldier: "重盾犬", rival: "lubu", imgBattle: "assets/heroes/battle/shu/guanyu.png", imgCasual: "assets/heroes/casual/guanyu_casual.png", imgDemon: "assets/heroes/demon/guanyu_demon.png", tree: makeTree("青龍疾風", "血月斬將") },
    { id: "zhangfei", name: "張飛", breed: "柴犬", fullName: "柴犬・張飛", role: "控場", elem: "🪨岩", cost: 82, dmg: 42, cd: 1.18, range: 1.55, targets: 3, stun: 0.32, color: "#d95232", favBuilding: "bbq", isSupport: false, soldier: "重盾犬", rival: "machao", imgBattle: "assets/heroes/battle/shu/zhangfei.png", imgCasual: "assets/heroes/casual/zhangfei_casual.png", imgDemon: "assets/heroes/demon/zhangfei_demon.png", tree: makeTree("長坂拒步", "狂柴裂地") },
    { id: "zhaoyun", name: "趙雲", breed: "金毛", fullName: "黃金獵犬・趙雲", role: "碎盾", elem: "⚡雷", cost: 78, dmg: 44, cd: 0.82, range: 1.85, targets: 2, color: "#3d9be8", favBuilding: "barracks", isSupport: false, soldier: "長槍犬", rival: "caocao", imgBattle: "assets/heroes/battle/shu/zhaoyun.png", imgCasual: "assets/heroes/casual/zhaoyun_casual.png", imgDemon: "assets/heroes/demon/zhaoyun_demon.png", tree: makeTree("七進連刺", "雷槍破盾") },
    { id: "machao", name: "馬超", breed: "哈士奇", fullName: "哈士奇・馬超", role: "破甲", elem: "❄️冰", cost: 86, dmg: 58, cd: 1.05, range: 1.85, targets: 1, color: "#35bda1", favBuilding: "kennel", isSupport: false, soldier: "長槍犬", rival: "zhangfei", imgBattle: "assets/heroes/battle/shu/machao.png", imgCasual: "assets/heroes/casual/machao_casual.png", imgDemon: "assets/heroes/demon/machao_demon.png", tree: makeTree("霜狼寒槍", "拆家破甲") },
    { id: "zhuge", name: "諸葛亮", breed: "邊牧", fullName: "邊牧・諸葛亮", role: "法師", elem: "⚡雷", cost: 92, dmg: 48, cd: 1.24, range: 2.65, targets: 3, color: "#4e7bf2", favBuilding: "academy", isSupport: false, soldier: "弓箭犬", rival: "zhouyu", imgBattle: "assets/heroes/battle/shu/zhuge.png", imgCasual: "assets/heroes/casual/zhuge_casual.png", imgDemon: "assets/heroes/demon/zhuge_demon.png", tree: makeTree("八卦神算", "九天驚雷") },
    { id: "zhouyu", name: "周瑜", breed: "狐狸犬", fullName: "狐狸犬・周瑜", role: "群攻", elem: "🔥火", cost: 88, dmg: 46, cd: 1.08, range: 2.45, targets: 3, color: "#eb5a2e", favBuilding: "academy", isSupport: false, soldier: "弓箭犬", rival: "zhuge", imgBattle: "assets/heroes/battle/wu/zhouyu.png", imgCasual: "assets/heroes/casual/zhouyu_casual.png", imgDemon: "assets/heroes/demon/zhouyu_demon.png", tree: makeTree("赤壁連營", "業火焚城") },
    { id: "lubu", name: "呂布", breed: "柯基", fullName: "柯基鬼神・呂布", role: "破甲", elem: "🔥火", cost: 120, dmg: 76, cd: 0.92, range: 1.9, targets: 2, color: "#e83558", favBuilding: "bbq", isSupport: false, soldier: "長槍犬", rival: "guanyu", imgBattle: "assets/heroes/battle/neutral/lubu.png", imgCasual: "assets/heroes/casual/lubu_casual.png", imgDemon: "assets/heroes/demon/lubu_demon.png", tree: makeTree("貼地衝鋒", "無雙修羅") },
    { id: "liubei", name: "劉備", breed: "薩摩耶", fullName: "薩摩耶・劉備", role: "輔助", elem: "✨仁", cost: 70, dmg: 0, cd: 4.0, range: 0, targets: 0, color: "#e8ad38", favBuilding: "hall", isSupport: true, soldier: "便當醫療犬", rival: null, imgBattle: "assets/heroes/battle/shu/liubei.png", imgCasual: "assets/heroes/casual/liubei_casual.png", imgDemon: "assets/heroes/demon/liubei_demon.png", tree: makeTree("仁德便當", "微笑債主") },
    { id: "caocao", name: "曹操", breed: "杜賓", fullName: "杜賓・曹操", role: "輔助", elem: "⚡霸", cost: 72, dmg: 0, cd: 4.2, range: 0, targets: 0, color: "#4d78db", favBuilding: "hall", isSupport: true, soldier: "督戰搖旗犬", rival: "zhaoyun", imgBattle: "assets/heroes/battle/wei/caocao.png", imgCasual: "assets/heroes/casual/caocao_casual.png", imgDemon: "assets/heroes/demon/caocao_demon.png", tree: makeTree("虎豹督戰", "奸雄暴掠") }
  ];

  const buildings = [
    { id: "hall", name: "主公府", ico: "🏯", w: 3, h: 3, wood: 30, meat: 10, resKey: "wood", rate: 10, color: "#d69e36", img: "assets/village/buildings/bldg_mansion.png", desc: "3×3 封地核心，劉備／曹操最愛入住" },
    { id: "bbq", name: "鮮肉烤坊", ico: "🍖", w: 3, h: 3, wood: 25, meat: 0, resKey: "meat", rate: 14, color: "#d95b38", img: "assets/village/buildings/bldg_bbq.png", desc: "3×3 產烤鮮肉，黃昏全村開飯聚集點" },
    { id: "barracks", name: "護國兵營", ico: "⛺", w: 3, h: 3, wood: 32, meat: 14, resKey: "iron", rate: 8, color: "#3d8cc4", img: "assets/village/buildings/bldg_barracks.png", desc: "3×3 強化出征小兵，緊鄰鍛造坊觸發加成" },
    { id: "forge", name: "百煉鍛造坊", ico: "⚒️", w: 2, h: 2, wood: 20, meat: 10, resKey: "iron", rate: 7, color: "#7f8f9e", img: "", desc: "2×2 產玄鐵，灰貴賓關羽磨刀首選" },
    { id: "academy", name: "觀星書院", ico: "🔭", w: 2, h: 2, wood: 22, meat: 14, resKey: "wood", rate: 7, color: "#7f5ce6", img: "", desc: "2×2 諸葛亮與周瑜專屬（住太近會互嗆）" },
    { id: "kennel", name: "豪華狗窩", ico: "🏠", w: 2, h: 2, wood: 16, meat: 8, resKey: "meat", rate: 6, color: "#5ba668", img: "", desc: "2×2 深夜打呼回體，緊鄰烤坊觸發深夜放毒" }
  ];

  const stages = [
    {
      id: "bamboo_1", name: "竹林青石陣", shortName: "竹林陣",
      wood: 40, meat: 30, iron: 12,
      cols: 7, rows: 10,
      path: [
        [3,0],[3,1],[2,1],[1,1],[1,2],[1,3],[2,3],[3,3],[4,3],[5,3],
        [5,4],[5,5],[4,5],[3,5],[2,5],[1,5],[1,6],[1,7],[2,7],[3,7],[4,7],[5,7],[5,8],[4,8],[3,8],[3,9]
      ],
      waves: [7, 10, 13, 16]
    },
    {
      id: "peach_2", name: "桃園雙橋關", shortName: "桃園關",
      wood: 56, meat: 44, iron: 18,
      cols: 7, rows: 10,
      path: [
        [1,0],[1,1],[1,2],[2,2],[3,2],[4,2],[5,2],[5,3],[5,4],[4,4],[3,4],[2,4],[1,4],
        [1,5],[1,6],[2,6],[3,6],[4,6],[5,6],[5,7],[4,7],[3,7],[3,8],[3,9]
      ],
      waves: [9, 13, 16, 20]
    }
  ];

  const storySlides = [
    { art: "assets/story/prologue_meteor.jpg", title: "序章・桃園大拆家", text: "黃昏時分，一顆冒著紫黑魔氣的過期罐頭從天砸翻烤肉爐！黃巾鼠軍一擁而上，各國犬將決定暫時休戰，聯手重建犬村。" },
    { art: "assets/heroes/casual/guanyu_casual.png", title: "第一章・奪回炭火爐", text: "灰貴賓・關羽在犬村換上青綠唐裝泡茶，卻放不下捲毛沾到黑霧的恥辱——出征帶回木材，把烤坊與兵營一塊塊蓋回來！" },
    { art: "assets/heroes/demon/lubu_demon.png", title: "終章預告・貼地鬼神", text: "搶不到頂級和牛的柯基・呂布徹底魔化！無論單人出征、雙人合作還是雙人 PK，都由你親手布陣迎戰。" }
  ];

  const terms = [
    { name: "⚔️ 出征（單人／合作／PK）", desc: "7×10 立體青石大棋盤。點空高台直接原地彈出點將盤，零捲動操作；預載雙人上下／左右對稱對戰版面。" },
    { name: "🏡 犬村（20×20 滿版拼磚）", desc: "全螢幕可拖曳縮放水墨封地。建築預留最終格數，狗狗全自動入住、6 分鐘日夜循環、狹路打架掉毛球。" },
    { name: "⚔️ 群攻（原清海）", desc: "專職同時橫掃多隻輕甲怪海（關羽、周瑜）。" },
    { name: "💎 碎盾 ／ 🛡️ 破甲", desc: "碎盾專打水藍護盾（2.2x 碎盾傷）；破甲貫穿重甲與頭目防禦。" },
    { name: "👑 帥帳輔助席", desc: "底部獨立 3 格金邊席位，劉備／曹操不佔高台位，全圖光環並定時派後勤巡邏犬。" },
    { name: "⛺ 下班犬兵", desc: "每將限招 1 隻站路面幫忙（重盾只擋 1 隻），時間到冒出「下班」沿路走回大門。" },
    { name: "🩸 全員魔化", desc: "點擊已上陣武將可原地切換魔化爆發，回村帶短暫暴走餘韻更容易開打。" },
    { name: "🌳 外置 9 節點天賦樹", desc: "局內純數值升級零彈窗，1→2→4→2 樹狀分岔全放在天賦視窗，隨時免費洗點。" }
  ];

  return { version, storageKey, heroes, buildings, stages, storySlides, terms };
})();
