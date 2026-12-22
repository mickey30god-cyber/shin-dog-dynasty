window.SHIN_AUTOTEST = (function () {
  function simStage(stage, strategy) {
    const D = window.SHIN_DATA;
    const pathLen = stage.path.length - 1;
    let gold = 190, hp = 20;
    const units = [];
    const pathSet = new Set(stage.path.map(([c, r]) => `${c},${r}`));
    const spots = [];
    for (let r = 1; r < stage.rows - 1; r++) {
      for (let c = 0; c < stage.cols; c++) {
        if (pathSet.has(`${c},${r}`)) continue;
        const adj = stage.path.filter(([pc, pr]) => Math.hypot(pc - c, pr - r) <= 2.1).length;
        if (adj >= 3) spots.push({ c, r, adj });
      }
    }
    spots.sort((a, b) => b.adj - a.adj);

    // 策略 A：無腦複製人（只瘋狂招同一隻火系周瑜） vs 策略 B：五行配陣（全屬性＋碎盾＋破甲＋群攻＋帥帳）
    const smartOrder = ["guanyu", "zhaoyun", "zhouyu", "machao", "zhangfei", "zhuge", "huangzhong", "liubei", "lubu"];
    const spamOrder = ["zhouyu"];
    let orderIdx = 0;
    let totalWavesCleared = 0, instakillWaves = 0, leakLog = [], totalSec = 0;
    let strongHits = 0, weakHits = 0;

    for (const wDef of stage.waves) {
      // 開波前嘗試招將或升等
      const pool = strategy === "smart" ? smartOrder : spamOrder;
      while (gold >= 60 && units.length < Math.min(spots.length, 10)) {
        const hid = pool[orderIdx % pool.length];
        const h = D.heroes.find(x => x.id === hid);
        if (!h || gold < h.cost) break;
        gold -= h.cost;
        if (h.isSupport) units.push({ h, isSupport: true, lv: 1, cd: 0 });
        else {
          const sp = spots[units.filter(u => !u.isSupport).length];
          if (!sp) break;
          units.push({ h, c: sp.c, r: sp.r, lv: 1, cd: 0, isSupport: false });
        }
        orderIdx++;
      }
      // 有餘錢就升等
      for (const u of units) {
        const upCost = 45 + u.lv * 35;
        if (!u.isSupport && u.lv < 5 && gold >= upCost) { gold -= upCost; u.lv++; }
      }

      // 跑這波模擬（dt = 0.2s）
      let spawnLeft = wDef.count, spawnT = 0, enemies = [], waveSec = 0, leaked = 0;
      const aura = 1 + units.filter(u => u.isSupport).length * 0.14;
      while ((spawnLeft > 0 || enemies.length > 0) && waveSec < 120 && hp > 0) {
        const dt = 0.2; waveSec += dt; totalSec += dt;
        if (spawnLeft > 0) {
          spawnT -= dt;
          if (spawnT <= 0) {
            spawnT = wDef.spawnGap;
            enemies.push({ p: 0, hp: wDef.hp, shield: wDef.shield, armor: wDef.armor, elem: wDef.elem, spd: wDef.speed, stun: 0 });
            spawnLeft--;
          }
        }
        for (const u of units) {
          if (u.isSupport) continue;
          u.cd -= dt;
          if (u.cd <= 0 && enemies.length) {
            const inR = enemies.filter(e => {
              const [ec, er] = stage.path[Math.min(pathLen, Math.floor(e.p))];
              return Math.hypot(ec - u.c, er - u.r) <= u.h.range + 0.35;
            });
            if (inR.length) {
              u.cd = u.h.cd;
              const tgts = inR.sort((a, b) => b.p - a.p).slice(0, u.h.targets || 1);
              for (const e of tgts) {
                const em = D.getElemMult(u.h.elem, e.elem);
                if (em.state === "strong") strongHits++;
                if (em.state === "weak") weakHits++;
                const rawAtk = (u.h.atk + (u.lv - 1) * 2) * aura * em.mult;
                if (e.shield > 0) {
                  e.shield = Math.max(0, e.shield - rawAtk * (u.h.role === "碎盾" ? 2.2 : 0.45));
                } else {
                  const armRed = u.h.role === "破甲" ? 0 : e.armor;
                  e.hp -= Math.max(1, rawAtk * (1 - armRed));
                }
              }
            }
          }
        }
        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          e.p += e.spd * dt;
          if (e.hp <= 0) { gold += wDef.goldPerKill; enemies.splice(i, 1); }
          else if (e.p >= pathLen) { hp = Math.max(0, hp - (wDef.isBoss ? 5 : 1)); leaked++; enemies.splice(i, 1); }
        }
      }
      if (leaked > 0) leakLog.push(`W${wDef.wave}(${D.ELEMENTS[wDef.elem].ico}漏${leaked})`);
      if (waveSec < 8 && !wDef.isBoss) instakillWaves++;
      if (hp <= 0) break;
      totalWavesCleared = wDef.wave;
    }

    return {
      strategy, cleared: totalWavesCleared, hpLeft: hp, unitsCount: units.length,
      avgWaveSec: Number((totalSec / Math.max(1, totalWavesCleared)).toFixed(1)),
      instakillWaves, leakLog, strongHits, weakHits
    };
  }

  function runFullReport() {
    const D = window.SHIN_DATA;
    const lines = [];
    lines.push(`=== 《真•犬國無雙 ${D.version}》20波全自動平衡實測心得 ===`);
    lines.push(`測試時間：${new Date().toLocaleString()}`);
    lines.push(`數值基準：攻擊力 1 起跳｜五元素相剋 1.45x / 0.65x｜無犬村外掛培養裸裝基準\n`);

    for (const st of D.stages) {
      const rSpam = simStage(st, "spam");
      const rSmart = simStage(st, "smart");
      lines.push(`【${st.name} (${st.cols}×${st.rows} · 20波)】`);
      lines.push(`  1) 無腦單屬複製人組：撐到第 ${rSpam.cleared}/20 波｜剩血 ${rSpam.hpLeft}/20｜平均每波 ${rSpam.avgWaveSec}s｜秒殺波=${rSpam.instakillWaves}`);
      lines.push(`     漏怪點：${rSpam.leakLog.slice(0, 6).join("、") || "無"}`);
      lines.push(`  2) 五行配陣策略組  ：撐到第 ${rSmart.cleared}/20 波｜剩血 ${rSmart.hpLeft}/20｜平均每波 ${rSmart.avgWaveSec}s｜秒殺波=${rSmart.instakillWaves}`);
      lines.push(`     剋屬命中 ${rSmart.strongHits} 次 vs 被剋 ${rSmart.weakHits} 次｜漏怪點：${rSmart.leakLog.slice(0, 6).join("、") || "無"}`);

      // 自動體感診斷結論
      let verdict = "";
      if (rSmart.cleared > rSpam.cleared) verdict = "✅ 策略有效！五行相剋＋碎盾破甲明顯贏過無腦單屬複製人。";
      else if (rSpam.cleared >= 20) verdict = "⚠️ 偏簡單：無腦單屬裸裝都能全通，建議略微調高後 10 波血量或藍盾。";
      else verdict = "⚖️ 裸裝具挑戰性：需搭配犬村打鐵神兵、烤坊剋屬便當與天賦樹方能穩通 20 波！";
      lines.push(`  ▶ 系統心得：${verdict}\n`);
    }
    lines.push("💡 把這段報告複製貼給 AI，就能直接針對漏怪波次、秒殺率或數值曲線精準調優！");
    return lines.join("\n");
  }

  return { runFullReport };
})();
