# 真•犬國無雙 (shin-dog-dynasty) v0.5.1

純前端 HTML / CSS / JS 零依賴水墨三國犬將塔防 × 32×32 模擬犬村建設 PWA 遊戲，直接部署至 GitHub Pages 即可於手機與桌面遊玩（支援離線快取、自動熱更新與雙人 WebRTC 合作／PK）。

## 目錄結構
- `index.html` / `manifest.json` / `sw.js` / `version.json`：主入口、PWA 設定、完整離線資源快取與自動熱更新版本號
- `css/style.css`：全站水墨 3D 視覺、桌面 3 欄戰術介面、4 階技能樹與神話無雙金紅樣式表
- `js/`：遊戲引擎共 12 支模組：
  - `data_terms.js`：34 名武將（蜀10／魏10／吳10／客卿4）、4 階 9 節點技能天賦、五元素相剋與 10 種合成、群體羈絆、6 章大王專屬機制、18 張戰中肉鴿錦囊、無盡裂隙 Tier 1–50+、10 棟功能建築與 13 種犬村筆刷
  - `save_manager.js`：獨立存檔 `shinDog_v1_save` 讀寫、版本遷移、8 小時離線產出與棋盤初始化
  - `combat_calc.js`：裝備數值、神話昇華與重鑄、天賦樹、乘法成長公式、元素合成／羈絆與犬村繁榮度純函式計算
  - `funny_events.js`：犬村搞笑隨機奇遇（卡卡西通靈／行動美容車／神秘門鈴）雙選項抉擇（資源 vs 下場戰場增益）
  - `audio_engine.js`：五音配樂循環播放與 Web Audio 合成音效（含魔王狂暴／神話昇華音效）
  - `board_renderer.js`：無框滿版戰鬥棋盤、天氣粒子、戰鼓光環與特效渲染
  - `village_engine.js`：32×32 自由選位／搬家犬村、日夜循環、燈籠微光、圓角名牌、資源分類收菜徽章與避水巡邏
  - `ui_shell.js`：水墨主畫面舞台、劇情過場、通用浮窗與觸控防誤觸封裝
  - `net_multiplayer.js`：4 碼房號 WebRTC 雙人合作／PK 同步與封包防作弊檢核
  - `cloud_admin.js`：跨裝置雲端設定與封測後台輔助
  - `autotest_sim.js`：13 項系統完整性＋5 位 QA 評審＋200 人個性玩家＋60 場多人對戰＋42 組經典（共 302 場）自動化實測引擎
  - `game.js`：主遊戲迴圈、20 波戰鬥引擎（目標鎖定／移位／國家主動技／一鍵全魔爆發）、嚴格建築解鎖制、4 階預覽確認技能樹與犬村互動總控
- `icons/`：PWA 桌面捷徑圖示
- `assets/heroes/`：34 位武將戰鬥／日常／魔化全套立繪（含魔關羽獨立魔化圖）與 4 種路面犬兵
- `assets/enemies/`：普通妖獸與 6 位章節大王立繪
- `assets/items/`：24 件裝備（武器／護甲／坐騎／搞笑飾品）水墨圖示
- `assets/battle/` 與 `assets/village/`：6 種戰場地貌、10 棟犬村建築（含核心 Lv.3 外觀）與地磚／造景圖磚
- `assets/story/`：序章、第 3～6 章專屬劇情插畫與勝敗結算圖（共 7 張 16:9 水墨插畫）
- `assets/props/`：柴犬外送員與 3 大搞笑奇遇事件插畫
- `assets/audio/`：五音水墨配樂 `bgm_title.mp3` 與 `bgm_battle.mp3`
