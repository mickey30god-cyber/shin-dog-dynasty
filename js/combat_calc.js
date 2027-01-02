window.SHIN_CALC = (function () {
  const D = window.SHIN_DATA;

  function isDrumTile(board, c, r) {
    return !!(board && board.drumTiles && board.drumTiles.includes(`${c},${r}`));
  }

  function isNearDrum(board, c, r) {
    if (!board || !board.drumTiles || !board.drumTiles.length || isDrumTile(board, c, r)) return false;
    return board.drumTiles.some(k => {
      const [dc, dr] = k.split(",").map(Number);
      return Math.abs(c - dc) <= 1 && Math.abs(r - dr) <= 1;
    });
  }

  // 戰鼓祭壇：可站主將（center: +35%攻/+45%速/+12%暴/+50%魔氣），周圍8格享鄰鼓光環（near: +20%攻/+28%速/+6%暴/+25%魔氣）
  function getDrumTier(board, c, r) {
    if (isDrumTile(board, c, r)) return { tier: "center", atk: 0.35, spd: 0.45, crit: 0.12, rage: 0.50, label: "🥁擂鼓主將 +35%攻/+45%速/+50%魔氣" };
    if (isNearDrum(board, c, r)) return { tier: "near",   atk: 0.20, spd: 0.28, crit: 0.06, rage: 0.25, label: "🥁鄰鼓光環 +20%攻/+28%速/+25%魔氣" };
    return null;
  }

  function sortHeroesByRole(arr) {
    const order = { "群攻": 1, "碎盾": 2, "破甲": 3, "對空": 4, "法師": 5, "控場": 6, "輔助": 7 };
    return [...arr].sort((a, b) => {
      const ba = a.isBossHero ? 1 : 0, bb = b.isBossHero ? 1 : 0;
      if (ba !== bb) return ba - bb;
      return (order[a.role] || 9) - (order[b.role] || 9) || a.cost - b.cost;
    });
  }

  // v1.0.0 專屬神兵計算（Lv.1 凡品 → Lv.5 神話無雙，按職業量身打造數值曲線！）
  function getWeaponStats(hero, weaponLv) {
    const maxW = D.MAX_WEAPON_LV || 5;
    const lv = Math.min(maxW, Math.max(1, Number(weaponLv) || 1));
    const atkTable    = [8,    18,   32,   50,   74];
    const atkPctTable = [0.00, 0.08, 0.16, 0.26, 0.40];
    const spdTable    = [0.00, 0.06, 0.12, 0.18, 0.25];
    const critTable   = [0.03, 0.05, 0.09, 0.13, 0.18];
    const critDmgTbl  = [0.00, 0.08, 0.18, 0.30, 0.45];
    const specTable   = [0.00, 0.08, 0.18, 0.32, 0.50];
    const idx = lv - 1;
    const role = hero ? hero.role : "群攻";
    const out = {
      lv,
      rankTitle: (D.WEAPON_RANK_TITLES && D.WEAPON_RANK_TITLES[idx]) || `Lv.${lv}`,
      isMythic: lv >= maxW,
      atk: atkTable[idx],
      atkPct: atkPctTable[idx],
      spd: spdTable[idx],
      crit: critTable[idx],
      critDmg: critDmgTbl[idx],
      elemBonus: (role === "法師" || role === "群攻") ? specTable[idx] : 0,
      shieldBonus: role === "碎盾" ? specTable[idx] : 0,
      bossBonus: (role === "破甲" || role === "對空") ? specTable[idx] : 0,
      solLife: (role === "輔助" || role === "控場") ? lv * 2 : 0,
      auraAdd: role === "輔助" ? [0.02, 0.05, 0.09, 0.14, 0.20][idx] : 0,
      auraCritAdd: role === "輔助" ? [0.01, 0.02, 0.04, 0.06, 0.09][idx] : 0
    };
    return out;
  }

  function formatWeaponStatsLine(hero, weaponLv) {
    const st = getWeaponStats(hero, weaponLv);
    const parts = [];
    if (hero && hero.isSupport) {
      parts.push(`全軍光環+${Math.round(st.auraAdd * 100)}%攻`);
      parts.push(`光環暴+${Math.round(st.auraCritAdd * 100)}%`);
      parts.push(`派兵加速+${Math.round(st.spd * 100)}%`);
      if (st.solLife) parts.push(`犬兵+${st.solLife}s`);
      return parts.join(" · ");
    }
    if (st.atk) parts.push(`攻+${st.atk}`);
    if (st.atkPct) parts.push(`攻幅+${Math.round(st.atkPct * 100)}%`);
    if (st.spd) parts.push(`速+${Math.round(st.spd * 100)}%`);
    if (st.crit) parts.push(`暴+${Math.round(st.crit * 100)}%`);
    if (st.critDmg) parts.push(`暴傷+${Math.round(st.critDmg * 100)}%`);
    if (st.shieldBonus) parts.push(`碎盾+${Math.round(st.shieldBonus * 100)}%`);
    if (st.bossBonus) parts.push(`斬王+${Math.round(st.bossBonus * 100)}%`);
    if (st.elemBonus) parts.push(`元素+${Math.round(st.elemBonus * 100)}%`);
    return parts.join(" · ");
  }

  // 保留舊簽章避免外部工具或相容層報錯
  function getEquipStats(item) {
    const out = { atk: 0, atkPct: 0, spd: 0, crit: 0, critDmg: 0, elemBonus: 0, shieldBonus: 0, bossBonus: 0, solLife: 0 };
    if (!item) return out;
    for (const [k, v] of Object.entries(item.fixed || {})) out[k] = (out[k] || 0) + v;
    return out;
  }
  function formatEquipStatsLine(item) { return formatWeaponStatsLine(null, (item && item.star) || 1); }
  function getItemHolder() { return null; }
  function scoreEquipForHero() { return 0; }

  // 檢查武將已鎖定的流派（"L" 左流派 / "R" 右流派 / null 未選）
  function getHeroBranchLock(save, heroId) {
    const h = D.heroes.find(x => x.id === heroId);
    if (!h) return null;
    const picked = (save && save.talents && save.talents[heroId]) || [];
    for (const id of picked) {
      const nd = h.tree.find(n => n.id === id);
      if (nd && (nd.branch === "L" || nd.branch === "R")) return nd.branch;
    }
    return null;
  }

  // 嚴格檢驗節點前置條件＋左右流派互斥鎖定
  function canLearnTalentNode(save, heroId, nodeId) {
    const h = D.heroes.find(x => x.id === heroId);
    if (!h) return { ok: false, reason: "找不到武將", blockedByBranch: false };
    const nd = h.tree.find(n => n.id === nodeId);
    if (!nd) return { ok: false, reason: "找不到技能節點", blockedByBranch: false };
    const picked = new Set((save && save.talents && save.talents[heroId]) || []);
    if (picked.has(nodeId)) return { ok: false, reason: "已學會此天賦", blockedByBranch: false };
    const lockedBranch = getHeroBranchLock(save, heroId);
    if (lockedBranch && (nd.branch === "L" || nd.branch === "R") && nd.branch !== lockedBranch) {
      const brMeta = (D.getHeroBranches && D.getHeroBranches(heroId)) || {};
      const lockName = (brMeta[lockedBranch] && brMeta[lockedBranch].name) || (lockedBranch === "L" ? "左流派" : "右流派");
      return { ok: false, reason: `已選【${lockName}】互斥鎖定（可點「🔄 免費洗點」隨時改流派）`, blockedByBranch: true };
    }
    const reqs = nd.req || [];
    const reqOk = !reqs.length || (nd.reqAny ? reqs.some(r => picked.has(r)) : reqs.every(r => picked.has(r)));
    if (!reqOk) {
      const reqNames = reqs.map(r => { const rn = h.tree.find(x => x.id === r); return rn ? rn.name : r; }).join("、");
      return { ok: false, reason: `需先學會前置：【${reqNames}】`, blockedByBranch: false };
    }
    return { ok: true, reason: "", blockedByBranch: false };
  }

  function getTalentStats(save, heroId) {
    const h = D.heroes.find(x => x.id === heroId);
    const picked = new Set((save && save.talents && save.talents[heroId]) || []);
    const out = {
      flatAtk: 0, atkPct: 0, spd: 0, crit: 0, critDmg: 0, targets: 0, solLife: 0,
      elemBonus: 0, shieldBonus: 0, bossBonus: 0, demonDmg: 0,
      auraPct: 0, auraCrit: 0, solCdPct: 0, solSpd: 0, buffDur: 0,
      cleaveEvery3: 0, cleaveDmgAdd: 0, killRage: 0, critDoubleRage: 0,
      shatterRadMul: 0, shatterDmgAdd: 0, execPct: 0, execDmgAdd: 0,
      airDmgAdd: 0, airGoldAdd: 0, snipeMulAdd: 0,
      stunAdd: 0, stunVulnAdd: 0, stunAoe: 0, chainAdd: 0,
      burnCapAdd: 0, burnExplode: 0, frostNeed3: 0, frostFreeze: 0,
      rockShredAdd: 0, windCapAdd: 0, pushBack: 0, defPen: 0,
      logiHealBonus: 0, logiGoldAdd: 0, logiRageAdd: 0
    };
    if (!h) return out;
    for (const n of h.tree) {
      if (!picked.has(n.id) || !n.fx) continue;
      for (const [k, v] of Object.entries(n.fx)) out[k] = (out[k] || 0) + v;
    }
    return out;
  }

  function getHeroFullStats(save, heroId, inBattleLv) {
    const h = D.heroes.find(x => x.id === heroId);
    const maxMeta = D.MAX_HERO_LV || 5;
    const maxBattle = D.MAX_BATTLE_LV || 5;
    const maxWpn = D.MAX_WEAPON_LV || 5;
    const metaLv = Math.min(maxMeta, Math.max(1, (save && save.heroLv && save.heroLv[heroId]) || 1));
    const weaponLv = Math.min(maxWpn, Math.max(1, (save && save.heroWeaponLv && save.heroWeaponLv[heroId]) || 1));
    const metaRankTitle = (D.HERO_RANK_TITLES && D.HERO_RANK_TITLES[metaLv - 1]) || `Lv.${metaLv}`;
    const ts = getTalentStats(save, heroId);
    const wSt = getWeaponStats(h, weaponLv);
    const acadB = (save && save.buildings) ? save.buildings.find(b => b.id === "academy") : null;
    const acadGlobalSpd = (acadB && (acadB.lv || 1) >= 3) ? 0.06 : 0;

    const bLv = Math.min(maxBattle, Math.max(1, inBattleLv || 1));
    const metaFlatAdd = (metaLv - 1) * 4;
    const baseFlat = h.atk + metaFlatAdd + ts.flatAtk + wSt.atk;
    const metaMul = 1 + (metaLv - 1) * 0.12;
    const metaCritAdd = (metaLv - 1) * 0.02;
    const battleLvMul = 1 + (bLv - 1) * (h.isBossHero ? 0.34 : 0.30);
    const atkPctMul = 1 + wSt.atkPct + (ts.atkPct || 0);
    const totalAtk = h.isSupport ? 0 : Math.max(10, Math.round(baseFlat * metaMul * battleLvMul * atkPctMul));
    const totalSpdPct = ts.spd + wSt.spd + acadGlobalSpd + (bLv - 1) * 0.08;
    const realCd = Math.max(0.24, h.cd / (1 + totalSpdPct));

    const supBaseAura = 0.12 + (bLv - 1) * 0.06;
    const supMetaAura = (metaLv - 1) * 0.03;
    const supAura = h.isSupport ? Math.min(0.68, supBaseAura + supMetaAura + wSt.auraAdd + (ts.auraPct || 0)) : 0;
    const supAuraCrit = h.isSupport ? Math.min(0.30, (ts.auraCrit || 0) + wSt.auraCritAdd + (metaLv - 1) * 0.01) : 0;
    const supSolCd = h.isSupport ? Math.max(12, Math.round(34 / (1 + (ts.solCdPct || 0) + wSt.spd * 0.60 + (metaLv - 1) * 0.06))) : 34;
    const supSolSpd = h.isSupport ? Number((2.15 * (1 + (ts.solSpd || 0))).toFixed(2)) : 2.15;
    const supBuffDur = h.isSupport ? Number((6.0 + (ts.buffDur || 0) + wSt.solLife * 0.20).toFixed(1)) : 6.0;

    return {
      metaLv, metaRankTitle, weaponLv, weaponRankTitle: wSt.rankTitle, weaponMythic: wSt.isMythic,
      baseAtk: h.atk + metaFlatAdd, eqAtk: wSt.atk, talAtk: ts.flatAtk,
      totalAtk, realCd, spdPct: totalSpdPct,
      crit: Math.min(0.92, (h.crit || 0) + metaCritAdd + ts.crit + wSt.crit),
      critDmg: (h.critDmg || 1.6) + (ts.critDmg || 0) + wSt.critDmg,
      elemBonus: ts.elemBonus + wSt.elemBonus,
      shieldBonus: (ts.shieldBonus || 0) + wSt.shieldBonus,
      bossBonus: (ts.bossBonus || 0) + wSt.bossBonus,
      solLife: ts.solLife + wSt.solLife,
      demonDmg: ts.demonDmg,
      targets: (h.targets || 1) + ts.targets,
      supAura, supAuraCrit, supSolCd, supSolSpd, supBuffDur,
      cleaveEvery3: ts.cleaveEvery3, cleaveDmgAdd: ts.cleaveDmgAdd, killRage: ts.killRage, critDoubleRage: ts.critDoubleRage,
      shatterRadMul: ts.shatterRadMul, shatterDmgAdd: ts.shatterDmgAdd, execPct: ts.execPct, execDmgAdd: ts.execDmgAdd,
      airDmgAdd: ts.airDmgAdd, airGoldAdd: ts.airGoldAdd, snipeMulAdd: ts.snipeMulAdd,
      stunAdd: ts.stunAdd, stunVulnAdd: ts.stunVulnAdd, stunAoe: ts.stunAoe, chainAdd: ts.chainAdd,
      burnCapAdd: ts.burnCapAdd, burnExplode: ts.burnExplode, frostNeed3: ts.frostNeed3, frostFreeze: ts.frostFreeze,
      rockShredAdd: ts.rockShredAdd, windCapAdd: ts.windCapAdd, pushBack: ts.pushBack, defPen: ts.defPen,
      logiHealBonus: ts.logiHealBonus, logiGoldAdd: ts.logiGoldAdd, logiRageAdd: ts.logiRageAdd
    };
  }

  function rangeBadgeText(h) {
    if (h.isSupport) return "👑全";
    return (h.dmgType === "magic" ? "🔮" : "⚔️") + (h.rangeTier || 1);
  }

  function recomputeBoardSynergies(board) {
    const bondMap = new Map();
    const bondedUids = new Set();
    const activeBonds = [];

    board.units.forEach(u => {
      bondMap.set(u.uid, { dmg: 0, spd: 0, crit: 0, mpen: 0, goldBonus: 0, rageAdd: 0, names: [] });
    });

    for (const bond of D.GROUP_BONDS) {
      const mems = board.units.filter(u => bond.members.includes(u.heroId));
      if (mems.length < 2) continue;
      const visited = new Set();
      let bestClusterTier = null;
      for (const m of mems) {
        if (visited.has(m.uid)) continue;
        const cluster = [], q = [m];
        visited.add(m.uid);
        while (q.length) {
          const cur = q.shift(); cluster.push(cur);
          for (const other of mems) {
            if (!visited.has(other.uid) && Math.hypot(cur.c - other.c, cur.r - other.r) <= 2.3) {
              visited.add(other.uid); q.push(other);
            }
          }
        }
        const uniq = new Set(cluster.map(x => x.heroId)).size;
        let tier = null;
        for (const t of bond.tiers) if (uniq >= t.need) tier = t;
        if (tier) {
          if (!bestClusterTier || tier.need > bestClusterTier.need) bestClusterTier = tier;
          for (const u of cluster) {
            bondedUids.add(u.uid);
            const bm = bondMap.get(u.uid);
            bm.dmg += tier.dmg || 0; bm.spd += tier.spd || 0; bm.crit += tier.crit || 0;
            bm.mpen += tier.mpen || 0; bm.goldBonus += tier.goldBonus || 0; bm.rageAdd += tier.rageAdd || 0;
            if (!bm.names.includes(`${bond.ico}${tier.label}`)) bm.names.push(`${bond.ico}${tier.label}`);
          }
        }
      }
      if (bestClusterTier) activeBonds.push({ ico: bond.ico, label: bestClusterTier.label, css: bond.css, goldBonus: bestClusterTier.goldBonus || 0 });
    }

    board.comboLinks = [];
    board.activeCombos = [];
    board.activeBonds = activeBonds;
    board.bondedUids = bondedUids;
    board.unitComboMap = new Map();
    board.unitBondMap = bondMap;
  }

  function detectWeakestElement(board) {
    return (board && board.curWaveDef && board.curWaveDef.elem) || "fire";
  }

  function computeVillageProsperity(save) {
    let score = 0;
    for (const b of ((save && save.buildings) || [])) {
      const def = D.buildings.find(x => x.id === b.id);
      if (def) score += (def.prosperity || 24) * (1 + ((b.lv || 1) - 1) * 0.45);
    }
    score = Math.round(score);
    let tier = D.PROSPERITY_TIERS[0];
    for (const t of D.PROSPERITY_TIERS) if (score >= t.min) tier = t;
    return { score, tier };
  }

  function encodeLordGift(lordName, tplId, star) {
    const payload = JSON.stringify({ n: (lordName || "").trim(), t: tplId, s: Number(star) || 5, k: Date.now() % 99999 });
    const bytes = new TextEncoder().encode(payload);
    let bin = "";
    bytes.forEach(b => bin += String.fromCharCode(b));
    return "SHIN-" + btoa(bin).replace(/=+$/g, "").split("+").join("-").split("/").join("_");
  }

  function decodeLordGift(code) {
    try {
      let s = (code || "").trim();
      if (!s.startsWith("SHIN-")) return null;
      s = s.slice(5).replace(/-/g, "+").replace(/_/g, "/");
      while (s.length % 4) s += "=";
      const bin = atob(s);
      const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (e) { return null; }
  }

  function getRunCardMods(runCards) {
    const out = {
      drumChargeMul: 0, drumPowerAdd: 0, rageMul: 0, demonDurAdd: 0, airDmgAdd: 0,
      antiStealthRanged: 0, upCostDisc: 0, shieldBlockAdd: 0, solLifeAdd: 0,
      waveInterest: 0, atkPctAll: 0, spdAll: 0, critAll: 0, critDmgAll: 0,
      shieldMulAdd: 0, bossMulAdd: 0, supAuraAdd: 0, supCdMul: 0, goldKillMul: 0,
      elemStrongAdd: 0, defPenAll: 0, regenEvery5: 0, skillCdDisc: 0, skillCostDisc: 0,
      demonDmgAdd: 0, demonRefund: 0
    };
    for (const cid of (runCards || [])) {
      const card = (D.TACTICAL_CARDS || []).find(c => c.id === cid);
      if (!card || !card.fx) continue;
      for (const [k, v] of Object.entries(card.fx)) out[k] = (out[k] || 0) + v;
    }
    return out;
  }

  function sortTargetsByMode(enemies, u, h, stage) {
    const mode = u.targetMode || (h.isRangedPhys ? "farthest" : "first");
    const arr = [...enemies];
    if (mode === "farthest") {
      return arr.sort((a, b) => {
        const [ac, ar] = stage.path[Math.min(stage.path.length - 1, Math.floor(a.pathIdx))];
        const [bc, br] = stage.path[Math.min(stage.path.length - 1, Math.floor(b.pathIdx))];
        return Math.hypot(bc - u.c, br - u.r) - Math.hypot(ac - u.c, ar - u.r);
      });
    }
    if (mode === "strongest") {
      return arr.sort((a, b) => ((b.isBoss ? 1e7 : 0) + (b.hp || 0) + (b.shield || 0)) - ((a.isBoss ? 1e7 : 0) + (a.hp || 0) + (a.shield || 0)));
    }
    if (mode === "shield") {
      return arr.sort((a, b) => ((b.shield > 0 ? 1 : 0) - (a.shield > 0 ? 1 : 0)) || (b.shield - a.shield) || (b.pathIdx - a.pathIdx));
    }
    if (mode === "flying") {
      return arr.sort((a, b) => ((b.flying ? 1 : 0) - (a.flying ? 1 : 0)) || (b.pathIdx - a.pathIdx));
    }
    return arr.sort((a, b) => b.pathIdx - a.pathIdx);
  }

  return {
    isDrumTile, isNearDrum, getDrumTier, sortHeroesByRole,
    getWeaponStats, formatWeaponStatsLine,
    getEquipStats, formatEquipStatsLine, getItemHolder, scoreEquipForHero,
    getHeroBranchLock, canLearnTalentNode,
    getTalentStats, getHeroFullStats, rangeBadgeText,
    recomputeBoardSynergies, detectWeakestElement, computeVillageProsperity,
    encodeLordGift, decodeLordGift,
    getRunCardMods, sortTargetsByMode
  };
})();
