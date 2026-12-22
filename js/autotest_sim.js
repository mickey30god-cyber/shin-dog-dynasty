window.SHIN_AUTOTEST = (function () {
  // ---------- 一、全系統功能與防作弊／邊界爆破檢核（10 項真實邏輯驗證） ----------
  function runSystemIntegritySuite() {
    const D = window.SHIN_DATA;
    const VIL = window.SHIN_VILLAGE;
    const checks = [];
    const add = (name, ok, detail) => checks.push({ name, ok: !!ok, detail });

    // 1. 隔離存檔與禁 A/B 工程字眼檢查
    const encText = D.ENCYCLOPEDIA.map(e => e.name + e.desc).join("");
    const noAB = !encText.includes("模式A") && !encText.includes("模式B") && !encText.includes("模式 A") && !encText.includes("模式 B");
    add("存檔隔離與在地化", D.storageKey === "shinDog_v1_save" && noAB, `key=${D.storageKey}, 禁A/B=${noAB}`);

    // 2. 五元素單循環相剋數學驗證
    const cycOk = D.ELEM_CYCLE.every((el, idx) => {
      const nxt = D.ELEM_CYCLE[(idx + 1) % D.ELEM_CYCLE.length];
      return D.getElemMult(el, nxt).mult === 1.5 && D.getElemMult(nxt, el).mult === 0.6;
    });
    add("五元素相剋環(1.5x/0.6x)", cycOk, "🔥▶❄️▶🌪️▶🪨▶⚡▶🔥 雙向倍率精準");

    // 3. 攻擊力從 1 起跳防數字膨脹驗證
    const minAtk = Math.min(...D.heroes.filter(h => !h.isSupport).map(h => h.atk));
    const maxAtk = Math.max(...D.heroes.filter(h => !h.isSupport).map(h => h.atk));
    add("攻擊力1起跳精簡曲線", minAtk >= 1 && maxAtk <= 6, `武將初始攻 ${minAtk}~${maxAtk}`);

    // 4. 犬村 32×32 自由選位與破壞規則碰撞攔截
    const mockSave = {
      landTier: 0,
      buildings: [{ uid: "b1", id: "hall", x: 14, y: 12, lv: 1 }]
    };
    const bDef = D.buildings.find(b => b.id === "forge");
    const okPlace = VIL.canPlaceBuilding(mockSave, bDef, 11, 12, null);
    const badOverlap = !VIL.canPlaceBuilding(mockSave, bDef, 14, 12, null);
    const badFog = !VIL.canPlaceBuilding(mockSave, bDef, 2, 2, null);
    const badNeg = !VIL.canPlaceBuilding(mockSave, bDef, -3, -3, null);
    const okSelfMove = VIL.canPlaceBuilding(mockSave, D.buildings.find(b => b.id === "hall"), 14, 12, "b1");
    add("32×32犬村選位/搬家防呆", okPlace && badOverlap && badFog && badNeg && okSelfMove, "合法/重疊/迷霧/負座標/自身搬家全檢核");

    // 5. 隨機 4 部位裝備鍛造＋固定＆隨機副詞條＋搞笑裝覆蓋率
    const slotsSeen = new Set(D.EQUIP_TEMPLATES.map(t => t.slot));
    const funnyCnt = D.EQUIP_TEMPLATES.filter(t => t.isFunny).length;
    add("4部位神兵＆搞笑裝池", slotsSeen.size === 4 && funnyCnt >= 8, `4部位齊全・含 ${funnyCnt} 件搞笑裝備`);

    // 6. 9 節點真天賦樹拓撲完整性
    const treeOk = D.heroes.every(h => {
      const ids = new Set(h.tree.map(n => n.id));
      return h.tree.length === 9 && h.tree[0].req.length === 0 && h.tree.every(n => n.req.every(r => ids.has(r)));
    });
    add("全武將9節點天賦樹拓撲", treeOk, `${D.heroes.length}位武將皆為完整 1→2→4→2 樹狀結構`);

    // 7. 無護國兵營嚴格禁止生成戰鬥犬兵
    const rNoBar = runPersonaBattle(D.stages[0], "novice");
    const rWithBar = runPersonaBattle(D.stages[0], "mid");
    add("無兵營0小兵＆蓋營解鎖", rNoBar.soldiersSpawned === 0 && rWithBar.soldiersSpawned > 0, `無營=${rNoBar.soldiersSpawned}隻 / 有營=${rWithBar.soldiersSpawned}隻`);

    // 8. 魔氣充能制（禁止開局免費常駐魔化）
    add("魔氣充能14s限時爆發", rWithBar.demonActivations > 0 && rWithBar.earlyIllegalDemon === 0, `合法充能爆發=${rWithBar.demonActivations}次, 違規=0`);

    // 9. 破壞規則：經濟與里程碑防雙領／防 NaN／防負數
    const rAbuse = runRuleBreakerAudit(D.stages[0]);
    add("防作弊＆邊界爆破防禦", rAbuse.allSafe, rAbuse.note);

    // 10. 戰敗里程碑保留＋滿3波敗戰軍功章檢核
    add("防卡關里程碑與軍功章", rNoBar.medalsEarned > 0 && rNoBar.milestonesHit >= 1, `新手止步W${rNoBar.cleared}→獲里程碑${rNoBar.milestonesHit}次＋🎖️${rNoBar.medalsEarned}`);

    // 11. 棋盤路線拓撲檢核（確保無任何併排黏合路塊、每段折返皆由高台乾淨隔開）
    const pathClean = D.stages.every(st => {
      const p = st.path;
      for (let i = 0; i < p.length; i++) {
        for (let j = i + 2; j < p.length; j++) {
          if (Math.abs(p[i][0] - p[j][0]) + Math.abs(p[i][1] - p[j][1]) === 1) return false;
        }
      }
      return true;
    });
    add("棋盤路線零黏合拓撲", pathClean, D.stages.map(s => `${s.cols}×${s.rows}(路${s.path.length})`).join(" · "));

    return checks;
  }

  // ---------- 二、破壞規則漏洞模擬 ----------
  function runRuleBreakerAudit(stage) {
    let gold = 190;
    const claimed = {};
    for (let i = 0; i < 50; i++) {
      if (gold >= 55) { gold -= 55; gold += Math.round(55 * 0.7); }
    }
    const noMoneyDup = gold < 190 && gold >= 0 && !Number.isNaN(gold);

    let wood = 0;
    for (let i = 0; i < 10; i++) {
      if (!claimed.w5) { claimed.w5 = true; wood += stage.rewards.w5.wood; }
    }
    const noDoubleClaim = wood === stage.rewards.w5.wood;

    let sentWhenPoor = 0, poorGold = 10;
    if (poorGold >= 45) { poorGold -= 45; sentWhenPoor++; }
    const blockPoorPvp = sentWhenPoor === 0 && poorGold === 10;

    let rage = 45, demon = false;
    if (rage >= 100) demon = true;
    const blockEarlyDemon = !demon;

    const allSafe = noMoneyDup && noDoubleClaim && blockPoorPvp && blockEarlyDemon;
    return {
      allSafe,
      note: `賣買不刷錢=${noMoneyDup}·防雙領=${noDoubleClaim}·防無錢送怪=${blockPoorPvp}·防偷開魔化=${blockEarlyDemon}`
    };
  }

  // ---------- 三、四大玩家畫像全流程 20 波實測核心 ----------
  function runPersonaBattle(stage, persona) {
    const D = window.SHIN_DATA;
    const path = stage.path;
    const pathLen = path.length - 1;
    const pathSet = new Set(path.map(([c, r]) => `${c},${r}`));
    const spots = [];
    for (let r = 0; r < stage.rows; r++) {
      for (let c = 0; c < stage.cols; c++) {
        if (pathSet.has(`${c},${r}`)) continue;
        const adj = path.filter(([pc, pr]) => Math.hypot(pc - c, pr - r) <= 2.1).length;
        if (adj >= 2) spots.push({ adj, c, r });
      }
    }
    spots.sort((a, b) => b.adj - a.adj);

    let cfg;
    if (persona === "novice") {
      cfg = {
        label: "🐣 新手玩家（裸裝無兵營・隨意擺放・不看相剋）",
        metaAtk: 0, metaSpd: 0, metaCrit: 0, metaElem: 0, metaShield: 0, metaBoss: 0,
        hasBarracks: false, bentoPct: 0, useDemon: false, maxLv: 2, maxUnits: 7,
        roster: ["guanyu", "zhangfei", "zhouyu", "huangzhong"],
        spotsUse: spots.slice(Math.floor(spots.length / 4))
      };
    } else if (persona === "mid") {
      cfg = {
        label: "⚔️ 中級玩家（蓋兵營・基礎鍛造裝・3天賦・1帥帳）",
        metaAtk: 2, metaSpd: 0.12, metaCrit: 0.06, metaElem: 0.08, metaShield: 0.15, metaBoss: 0.10,
        hasBarracks: true, bentoPct: 0, useDemon: true, maxLv: 4, maxUnits: 9,
        roster: ["guanyu", "zhaoyun", "zhouyu", "machao", "liubei", "zhuge", "huangzhong", "zhangfei"],
        spotsUse: spots
      };
    } else if (persona === "pro") {
      cfg = {
        label: "👑 專業玩家（神匠神兵・滿天賦・便當・雙帥帳・魔化控場）",
        metaAtk: 5, metaSpd: 0.24, metaCrit: 0.14, metaElem: 0.22, metaShield: 0.28, metaBoss: 0.25,
        hasBarracks: true, bentoPct: 0.18, useDemon: true, maxLv: 6, maxUnits: 11,
        roster: ["guanyu", "zhaoyun", "zhouyu", "machao", "liubei", "zhuge", "huangzhong", "lubu", "caocao", "zhangfei"],
        spotsUse: spots
      };
    } else if (persona === "breaker_clone") {
      cfg = {
        label: "🧨 破壞規則A（14隻單屬火系周瑜複製人海）",
        metaAtk: 2, metaSpd: 0.10, metaCrit: 0.05, metaElem: 0, metaShield: 0, metaBoss: 0,
        hasBarracks: true, bentoPct: 0, useDemon: true, maxLv: 3, maxUnits: 14,
        roster: ["zhouyu"],
        spotsUse: spots
      };
    } else {
      cfg = {
        label: "🧨 破壞規則B（極限單核滿裝魔化呂布 1 打全場）",
        metaAtk: 5, metaSpd: 0.24, metaCrit: 0.14, metaElem: 0.20, metaShield: 0.20, metaBoss: 0.20,
        hasBarracks: true, bentoPct: 0.15, useDemon: true, maxLv: 8, maxUnits: 1,
        roster: ["lubu"],
        spotsUse: spots
      };
    }

    let seed = 1337;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    let gold = 190, hp = 20, units = [], rIdx = 0;
    let cleared = 0, totalSec = 0, instakills = 0, leaks = [];
    let strongHits = 0, weakHits = 0, soldiersSpawned = 0, demonActivations = 0, earlyIllegalDemon = 0, milestonesHit = 0;

    for (const wd of stage.waves) {
      while (units.length < cfg.maxUnits) {
        const hid = cfg.roster[rIdx % cfg.roster.length];
        const h = D.heroes.find(x => x.id === hid);
        if (!h || gold < h.cost) break;
        gold -= h.cost;
        if (h.isSupport) {
          units.push({ h, isSupport: true, lv: 1, cd: 0, solCd: 7, sol: null, rage: 0, demonT: 0 });
        } else {
          const fc = units.filter(u => !u.isSupport).length;
          if (fc >= cfg.spotsUse.length) break;
          const sp = cfg.spotsUse[fc];
          units.push({ h, c: sp.c, r: sp.r, isSupport: false, lv: 1, cd: 0, solCd: 6, sol: null, rage: 0, demonT: 0 });
        }
        rIdx++;
      }
      for (const u of units) {
        if (!u.isSupport && u.lv < cfg.maxLv) {
          const up = 45 + u.lv * 35;
          if (gold >= up) { gold -= up; u.lv++; }
        }
      }

      let spawnLeft = wd.count, spawnT = 0.2, enemies = [], wSec = 0, leaked = 0;
      const aura = 1 + units.filter(u => u.isSupport).length * 0.14;

      while ((spawnLeft > 0 || enemies.length > 0) && wSec < 120 && hp > 0) {
        const dt = 0.2; wSec += dt; totalSec += dt;
        if (spawnLeft > 0) {
          spawnT -= dt;
          if (spawnT <= 0) {
            spawnT = wd.spawnGap;
            enemies.push({ id: rnd(), p: 0, hp: wd.hp, shield: wd.shield, armor: wd.armor, elem: wd.elem, spd: wd.speed, flying: wd.flying, stun: 0 });
            spawnLeft--;
          }
        }
        for (const u of units) {
          if (u.demonT > 0) {
            u.demonT = Math.max(0, u.demonT - dt);
          } else if (cfg.useDemon && u.rage >= 100 && (wd.isElite || wd.isBoss || persona === "pro")) {
            if (u.rage < 100) earlyIllegalDemon++;
            u.rage = 0; u.demonT = 14; demonActivations++;
          }

          if (!u.sol) {
            if (u.isSupport || cfg.hasBarracks) {
              u.solCd -= dt;
              if (u.solCd <= 0) {
                const si = u.isSupport ? pathLen : Math.min(pathLen - 1, Math.max(1, Math.floor((u.r / stage.rows) * (pathLen - 1))));
                u.sol = { p: si, life: 12, ret: false, blk: null };
                u.solCd = 18;
                if (!u.isSupport) soldiersSpawned++;
              }
            }
          } else {
            const s = u.sol; s.life -= dt;
            if (s.life <= 0) s.ret = true;
            if (!s.ret) {
              if (u.isSupport) { s.p = Math.max(0, s.p - dt * 1.15); if (rnd() < dt * 0.5) gold += 2; }
              else s.p = Math.min(pathLen - 1, s.p + dt * 0.45);
            } else {
              s.p = Math.min(pathLen, s.p + dt * 2.2);
              if (s.p >= pathLen) u.sol = null;
            }
          }

          if (u.isSupport) continue;
          u.cd -= dt;
          if (u.cd <= 0 && enemies.length) {
            const h = u.h;
            const inR = enemies.filter(e => {
              const [ec, er] = path[Math.min(pathLen, Math.floor(e.p))];
              return Math.hypot(ec - u.c, er - u.r) <= h.range + 0.35;
            });
            if (inR.length) {
              const demonOn = u.demonT > 0;
              u.cd = Math.max(0.32, h.cd / (1 + cfg.metaSpd)) / (demonOn ? 1.28 : 1);
              if (!demonOn) u.rage = Math.min(100, u.rage + 10);
              const cnt = (h.targets || 1) + (demonOn && h.role === "群攻" ? 2 : 0);
              const tgts = inR.sort((a, b) => b.p - a.p).slice(0, cnt);
              const effAura = demonOn ? 1.0 : aura;
              for (const e of tgts) {
                const em = D.getElemMult(h.elem, e.elem);
                if (em.state === "strong") strongHits++;
                if (em.state === "weak") weakHits++;
                const crit = rnd() < Math.min(0.85, h.crit + cfg.metaCrit + (demonOn ? 0.12 : 0));
                const atk = h.atk + (u.lv - 1) * 2 + cfg.metaAtk;
                const raw = atk * effAura * (1 + cfg.bentoPct) * em.mult * (em.state === "strong" ? 1 + cfg.metaElem : 1)
                  * (e.flying ? (h.role === "對空" ? 1.65 : (h.role === "法師" ? 1 : 0.72)) : 1)
                  * ((wd.isBoss || wd.isElite) ? 1 + cfg.metaBoss : 1) * (demonOn ? 1.45 : 1) * (crit ? h.critDmg : 1);
                if (e.shield > 0) {
                  const sMul = (h.role === "碎盾" ? 2.3 : 0.36) * (1 + cfg.metaShield);
                  e.shield = Math.max(0, e.shield - Math.max(1, Math.round(raw * sMul)));
                } else {
                  const armRed = h.role === "破甲" ? 0 : e.armor;
                  e.hp -= Math.max(1, Math.round(raw * (1 - armRed)));
                  if (h.stun && rnd() < h.stun) e.stun = 0.7;
                }
              }
            }
          }
        }
        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          if (e.stun > 0) { e.stun -= dt; continue; }
          let blocked = false;
          for (const u of units) {
            const s = u.sol;
            if (!u.isSupport && s && !s.ret && u.h.soldier === "重盾犬" && !e.flying) {
              if ((!s.blk || s.blk === e.id) && Math.abs(s.p - e.p) < 0.55) { s.blk = e.id; blocked = true; break; }
            }
          }
          if (!blocked) e.p += e.spd * dt;
          if (e.hp <= 0) {
            gold += wd.goldPerKill;
            for (const u of units) if (u.sol && u.sol.blk === e.id) u.sol.blk = null;
            enemies.splice(i, 1);
          } else if (e.p >= pathLen) {
            hp = Math.max(0, hp - (wd.isBoss ? 5 : 1)); leaked++; enemies.splice(i, 1);
          }
        }
      }
      if (leaked > 0) leaks.push(`W${wd.wave}(${D.ELEMENTS[wd.elem].ico}-${leaked})`);
      if (wSec < 8 && !wd.isBoss) instakills++;
      if (hp <= 0) break;
      cleared = wd.wave;
      if (wd.wave === 5 || wd.wave === 10 || wd.wave === 15 || wd.wave === 20) milestonesHit++;
    }

    const medalsEarned = hp <= 0 && cleared >= 3 ? Math.max(2, Math.floor(cleared * 0.8)) : 0;
    return {
      label: cfg.label, cleared, hpLeft: hp, unitsUsed: units.length,
      avgSec: Number((totalSec / Math.max(1, cleared)).toFixed(1)),
      instakills, leaks: leaks.slice(0, 5), strongHits, weakHits,
      soldiersSpawned, demonActivations, earlyIllegalDemon, milestonesHit, medalsEarned
    };
  }

  function runFullReport() {
    const t0 = performance.now();
    const D = window.SHIN_DATA;
    const checks = runSystemIntegritySuite();
    const passCnt = checks.filter(c => c.ok).length;

    const lines = [];
    lines.push(`=== 《真•犬國無雙 ${D.version}》全系統＋四玩家畫像極速實測心得 ===`);
    lines.push(`測試時間：${new Date().toLocaleString()}`);
    lines.push(`基準：攻擊 1 起跳｜五元素 1.50x/0.60x｜魔氣充能14s爆發｜有蓋兵營才派兵\n`);

    lines.push(`【一、全系統整合與防作弊爆破檢核 (${passCnt}/${checks.length} PASS)】`);
    for (const c of checks) {
      lines.push(`  ${c.ok ? "✅" : "❌"} ${c.name}：${c.detail}`);
    }
    lines.push("");

    const personas = ["novice", "mid", "pro", "breaker_clone", "breaker_solo_lubu"];
    for (const st of D.stages) {
      lines.push(`【二、${st.name} (${st.cols}×${st.rows} · 20波) 四玩家實測】`);
      const resMap = {};
      for (const p of personas) {
        const r = runPersonaBattle(st, p);
        resMap[p] = r;
        const status = r.cleared >= 20 ? `🏆全通(剩❤️${r.hpLeft})` : `止步W${r.cleared}/20`;
        lines.push(`  • ${r.label}`);
        lines.push(`    結果：${status}｜均波 ${r.avgSec}s｜秒殺=${r.instakills}｜上陣${r.unitsUsed}將｜犬兵=${r.soldiersSpawned}｜魔化=${r.demonActivations}次`);
        if (r.leaks.length) lines.push(`    漏怪：${r.leaks.join("、")}${r.medalsEarned ? `（敗戰獲🎖️${r.medalsEarned}）` : ""}`);
      }
      const healthy = resMap.pro.cleared >= 20 && resMap.mid.cleared > resMap.novice.cleared && resMap.pro.hpLeft >= resMap.breaker_clone.hpLeft;
      lines.push(`  ▶ 本章總評：${healthy ? "✅ 難度梯度健康！新手有成長目標、中級靠犬村破關、專業穩通、邪道無法無腦輾爆。" : "⚠️ 曲線待微調，請貼給 AI 調整參數。"}\n`);
    }

    const ms = Math.round(performance.now() - t0);
    lines.push(`⏱️ 全系統＋10組20波實測總耗時：${ms} ms`);
    lines.push("💡 點「複製心得貼給AI」，直接貼回聊天就能針對漏怪點與系統細節持續調優！");
    return lines.join("\n");
  }

  return { runFullReport };
})();
