window.SHIN_DATA = {
  version: "v0.1.0",
  storageKey: "shinDog_v1_save",
  terms: [
    { name: "出征", desc: "7×10 水墨大棋盤關卡。攻擊武將站高台、犬兵守路面、輔助坐帥帳席；打贏帶回木材與戰利品。" },
    { name: "犬村", desc: "20×20 拼磚自由封地（開局中央 10×10 可用）。蓋房預留最終格數，犬武將全自動入住並過 6 分鐘日夜作息。" },
    { name: "群攻", desc: "正式取代舊稱「清海」。擅長同時橫掃多隻輕甲敵軍，例如灰貴賓・關羽。" },
    { name: "碎盾", desc: "專打水藍護盾，破盾附加短暫易傷利於集火。" },
    { name: "破甲", desc: "針對重甲與頭目防禦，配合元素反應打穿前排。" },
    { name: "帥帳席", desc: "棋盤下方獨立 3 格，供不攻擊輔助主公入座，不佔高台位並派出後勤巡邏犬。" },
    { name: "下班犬兵", desc: "每將限召 1 隻。重盾只擋 1 隻；時間到冒出「下班啦」沿路走回大門。" },
    { name: "魔化", desc: "全員黑化質變狀態，出征爆發更猛，回村後帶短暫暴走餘韻、更容易打架。" }
  ],
  heroes: [
    { id: "guanyu", name: "灰貴賓・關羽", role: "群攻", element: "風", cost: 80, dmg: 44, cd: 1.0, rangeCells: 2, favBuilding: "forge", isSupport: false, soldier: "重盾犬", demon: true, rival: "lubu" },
    { id: "zhangfei", name: "柴犬・張飛", role: "控場", element: "岩", cost: 85, dmg: 38, cd: 1.25, rangeCells: 1, favBuilding: "bbq", isSupport: false, soldier: "重盾犬", demon: true, rival: "machao" },
    { id: "zhaoyun", name: "黃金獵犬・趙雲", role: "碎盾", element: "雷", cost: 80, dmg: 40, cd: 0.85, rangeCells: 2, favBuilding: "barracks", isSupport: false, soldier: "長槍犬", demon: true, rival: "caocao" },
    { id: "machao", name: "哈士奇・馬超", role: "破甲", element: "冰", cost: 90, dmg: 52, cd: 1.1, rangeCells: 2, favBuilding: "kennel", isSupport: false, soldier: "長槍犬", demon: true, rival: "zhangfei" },
    { id: "zhuge", name: "邊牧・諸葛亮", role: "法師", element: "雷", cost: 95, dmg: 48, cd: 1.35, rangeCells: 3, favBuilding: "academy", isSupport: false, soldier: "弓箭犬", demon: true, rival: "zhouyu" },
    { id: "zhouyu", name: "狐狸犬・周瑜", role: "群攻", element: "火", cost: 90, dmg: 46, cd: 1.15, rangeCells: 3, favBuilding: "academy", isSupport: false, soldier: "弓箭犬", demon: true, rival: "zhuge" },
    { id: "lubu", name: "柯基・呂布", role: "破甲", element: "火", cost: 130, dmg: 70, cd: 0.95, rangeCells: 2, favBuilding: "forge", isSupport: false, soldier: "長槍犬", demon: true, rival: "guanyu" },
    { id: "liubei", name: "薩摩耶・劉備", role: "輔助", element: "風", cost: 70, dmg: 0, cd: 4.0, rangeCells: 0, favBuilding: "hall", isSupport: true, soldier: "便當醫療犬", demon: true, rival: null },
    { id: "caocao", name: "杜賓・曹操", role: "輔助", element: "岩", cost: 75, dmg: 0, cd: 4.5, rangeCells: 0, favBuilding: "hall", isSupport: true, soldier: "督戰搖旗犬", demon: true, rival: "zhaoyun" }
  ],
  buildings: [
    { id: "hall", name: "主公府", w: 3, h: 3, wood: 30, meat: 10, resKey: "wood", yieldPerMin: 8, img: "assets/village/buildings/bldg_mansion.png" },
    { id: "bbq", name: "鮮肉烤坊", w: 3, h: 3, wood: 25, meat: 0, resKey: "meat", yieldPerMin: 12, img: "assets/village/buildings/bldg_bbq.png" },
    { id: "barracks", name: "護國兵營", w: 3, h: 3, wood: 35, meat: 15, resKey: "iron", yieldPerMin: 6, img: "assets/village/buildings/bldg_barracks.png" },
    { id: "forge", name: "百煉鍛造坊", w: 2, h: 2, wood: 20, meat: 10, resKey: "iron", yieldPerMin: 5, img: "" },
    { id: "academy", name: "觀星書院", w: 2, h: 2, wood: 22, meat: 15, resKey: "wood", yieldPerMin: 5, img: "" },
    { id: "kennel", name: "豪華狗窩", w: 2, h: 2, wood: 15, meat: 10, resKey: "meat", yieldPerMin: 4, img: "" }
  ],
  stages: [
    {
      id: "bamboo_1", name: "第一章・竹林青石陣", wood: 35, meat: 25, iron: 10,
      path: [
        [3,0],[3,1],[2,1],[1,1],[1,2],[1,3],[2,3],[3,3],[4,3],[5,3],
        [5,4],[5,5],[4,5],[3,5],[2,5],[1,5],[1,6],[1,7],[2,7],[3,7],[4,7],[5,7],[5,8],[3,8],[3,9]
      ],
      waves: [6, 9, 12]
    },
    {
      id: "peach_2", name: "第二章・桃園雙橋關", wood: 50, meat: 35, iron: 16,
      path: [
        [1,0],[1,1],[1,2],[2,2],[3,2],[4,2],[5,2],[5,3],[5,4],[4,4],[3,4],[2,4],[1,4],
        [1,5],[1,6],[2,6],[3,6],[4,6],[5,6],[5,7],[4,7],[3,7],[3,8],[3,9]
      ],
      waves: [8, 12, 16]
    }
  ],
  storySlides: [
    { art: "assets/story/prologue_meteor.jpg", text: "序章・桃園大拆家：黃昏時分，一顆冒著黑霧的罐頭砸翻烤肉爐，各路犬將體內魔氣蠢蠢欲動。" },
    { art: "assets/heroes/casual/guanyu_casual.png", text: "灰貴賓・關羽換下戰甲泡茶，卻發現捲毛沾上黑霧；出征打回木材，才能把犬村一塊塊蓋回來。" },
    { art: "assets/heroes/demon/lubu_demon.png", text: "柯基・呂布魔化現身！別忘了這是一份全新獨立存檔（shinDog_v1_），舊版《犬國無雙》完全不受影響。" }
  ]
};
