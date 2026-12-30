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

  function sortHeroesByRole(arr) {
    const order = { "群攻": 1, "碎盾": 2, "破甲": 3, "對空": 4, "法師": 5, "控場": 6, "輔助": 7 };
    return [...arr].sort((a, b) => {
      const ba = a.isBossHero ? 1 : 0, bb = b.isBossHero ? 1 : 0;
      if (ba !== bb) return ba - bb;
      return (order[a.role] || 9) - (order[b.role] || 9) || a.cost - b.cost;
    });
  }

  function getEquipStats(item) {
    const out = { atk: 0, atkPct: 0, spd: 0, crit: 0, critDmg: 0, elemBonus: 0, shieldBonus: 0, bossBonus: 0, solLife: 0 };
    if (!item) return out;
    const starMul = (1 + ((item.star || 1) - 1) * 0.16) * (item.rarity === "mythic" ? 1.30 : 1.0);
    for (const [k, v] of Object.entries(item.fixed || {})) {
      out[k] = (out[k] || 0) + (k === "atk" || k === "solLife" ? Math.round(v * starMul) : v * starMul);
    }
    for (const r of (item.random || [])) out[r.key] = (out[r.key] || 0) + r.val;
    return out;
  }

  function formatEquipStatsLine(item) {
    const st = getEquipStats(item), parts = [];
    if (st.atk) parts.push(`攻+${st.atk}`);
    if (st.atkPct) parts.push(`攻幅+${Math.round(st.atkPct * 100)}%`);
    if (st.spd) parts.push(`速+${Math.round(st.spd * 100)}%`);
    if (st.crit) parts.push(`暴+${Math.round(st.crit * 100)}%`);
    if (st.critDmg) parts.push(`暴傷+${Math.round(st.critDmg * 100)}%`);
    if (st.elemBonus) parts.push(`剋屬+${Math.round(st.elemBonus * 100)}%`);
    if (st.shieldBonus) parts.push(`碎盾+${Math.round(st.shieldBonus * 100)}%`);
    if (st.bossBonus) parts.push(`打王+${Math.round(st.bossBonus * 100)}%`);
    if (st.solLife) parts.push(`兵時+${st.solLife}s`);
    return parts.join(" · ") || "基礎屬性";
  }

  function getItemHolder(save, uid) {
    for (const h of D.heroes) {
      const eq = save.equipped[h.id];
      if (!eq) continue;
      for (const s of Object.keys(eq)) if (eq[s] === uid) return h;
    }
    return null;
  }

  function scoreEquipForHero(item, hero) {
    if (!item || !hero) return 0;
    const st = getEquipStats(item), tpl = D.EQUIP_TEMPLATES.find(t => t.id === item.tplId);
    let score = st.atk * 10 + st.atkPct * 95 + st.spd * 65 + st.crit * 75 + st.critDmg * 35 + st.elemBonus * 45 + st.shieldBonus * 25 + st.bossBonus * 25 + st.solLife * 3;
    if (item.rarity === "mythic") score += 35;
    if (hero.role === "碎盾") score += st.shieldBonus * 80 + st.spd * 30;
    if (hero.role === "破甲") score += st.bossBonus * 80 + st.atk * 5 + st.crit * 30;
    if (hero.role === "群攻") score += st.atk * 6 + st.elemBonus * 35;
    if (hero.role === "法師") score += st.elemBonus * 75 + st.crit * 25;
    if (hero.role === "輔助") score += st.solLife * 14 + st.spd * 25 + st.crit * 20;
    if (tpl && tpl.prefRoles && tpl.prefRoles.includes(hero.role)) score += 18;
    if (tpl && tpl.prefElem && tpl.prefElem === hero.elem) score += 22;
    return Math.round(score);
  }

  function getTalentStats(save, heroId) {
    const h = D.heroes.find(x => x.id === heroId);
    const picked = new Set((save.talents && save.talents[heroId]) || []);
    const out = { flatAtk: 0, atkPct: 0, spd: 0, crit: 0, critDmg: 0, targets: 0, solLife: 0, elemBonus: 0, shieldBonus: 0, bossBonus: 0, demonDmg: 0, auraPct: 0, auraCrit: 0, solCdPct: 0, solSpd: 0, buffDur: 0 };
    if (!h) return out;
    for (const n of h.tree) {
      if (!picked.has(n.id) || !n.fx) continue;
      for (const [k, v] of Object.entries(n.fx)) out[k] = (out[k] || 0) + v;
    }
    return out;
  }

  function getHeroFullStats(save, heroId, inBattleLv) {
    const h = D.heroes.find(x => x.id === heroId);
    const metaLv = (save.heroLv && save.heroLv[heroId]) || 1;
    const ts = getTalentStats(save, heroId);
    const eqRec = (save.equipped && save.equipped[heroId]) || {};
    const eqSum = { atk: 0, atkPct: 0, spd: 0, crit: 0, critDmg: 0, elemBonus: 0, shieldBonus: 0, bossBonus: 0, solLife: 0 };
    for (const slot of Object.keys(D.EQUIP_SLOTS)) {
      const uid = eqRec[slot];
      const it = uid ? save.bag.find(x => x.uid === uid) : null;
      if (!it) continue;
      const st = getEquipStats(it);
      for (const k of Object.keys(eqSum)) eqSum[k] += st[k];
    }
    const bLv = inBattleLv || 1;
    const baseFlat = h.atk + Math.floor((metaLv - 1) * 0.4) + ts.flatAtk + eqSum.atk;
    const metaMul = 1 + Math.min(0.45, (metaLv - 1) * 0.045);
    const battleLvMul = 1 + (bLv - 1) * (h.isBossHero ? 0.20 : 0.17);
    const atkPctMul = 1 + eqSum.atkPct + (ts.atkPct || 0);
    const totalAtk = h.isSupport ? 0 : Math.max(1, Math.round(baseFlat * metaMul * battleLvMul * atkPctMul));
    const totalSpdPct = ts.spd + eqSum.spd + (bLv - 1) * 0.04;
    const realCd = Math.max(0.30, h.cd / (1 + totalSpdPct));

    const supBaseAura = 0.12 + (bLv - 1) * 0.04;
    const supMetaAura = Math.min(0.12, (metaLv - 1) * 0.01);
    const supEqAura = Math.min(0.16, eqSum.atk * 0.008 + eqSum.atkPct * 0.25 + eqSum.elemBonus * 0.12);
    const supAura = h.isSupport ? Math.min(0.55, supBaseAura + supMetaAura + supEqAura + (ts.auraPct || 0)) : 0;
    const supAuraCrit = h.isSupport ? Math.min(0.20, (ts.auraCrit || 0) + eqSum.crit * 0.25) : 0;
    const supSolCd = h.isSupport ? Math.max(14, Math.round(36 / (1 + (ts.solCdPct || 0) + eqSum.spd * 0.55 + eqSum.solLife * 0.03))) : 36;
    const supSolSpd = h.isSupport ? Number((2.15 * (1 + (ts.solSpd || 0))).toFixed(2)) : 2.15;
    const supBuffDur = h.isSupport ? Number((6.0 + (ts.buffDur || 0) + eqSum.solLife * 0.25).toFixed(1)) : 6.0;

    return {
      metaLv, baseAtk: h.atk + Math.floor((metaLv - 1) * 0.4), eqAtk: eqSum.atk, talAtk: ts.flatAtk,
      totalAtk, realCd, spdPct: totalSpdPct,
      crit: Math.min(0.88, (h.crit || 0) + ts.crit + eqSum.crit),
      critDmg: (h.critDmg || 1.6) + (ts.critDmg || 0) + eqSum.critDmg,
      elemBonus: ts.elemBonus + eqSum.elemBonus,
      shieldBonus: (ts.shieldBonus || 0) + eqSum.shieldBonus,
      bossBonus: (ts.bossBonus || 0) + eqSum.bossBonus,
      solLife: ts.solLife + eqSum.solLife,
      demonDmg: ts.demonDmg,
      targets: (h.targets || 1) + ts.targets,
      supAura, supAuraCrit, supSolCd, supSolSpd, supBuffDur
    };
  }

  function rangeBadgeText(h) {
    if (h.isSupport) return "👑全";
    return (h.dmgType === "magic" ? "🔮" : "⚔️") + (h.rangeTier || 1);
  }

  function recomputeBoardSynergies(board) {
    const links = [];
    const comboMap = new Map();
    const bondMap = new Map();
    const bondedUids = new Set();
    const activeCombos = [];
    const activeBonds = [];

    board.units.forEach(u => {
      comboMap.set(u.uid, []);
      bondMap.set(u.uid, { dmg: 0, spd: 0, crit: 0, mpen: 0, goldBonus: 0, rageAdd: 0, names: [] });
    });

    const seenComboIds = new Set();
    for (let i = 0; i < board.units.length; i++) {
      for (let j = i + 1; j < board.units.length; j++) {
        const a = board.units[i], b = board.units[j];
        if (Math.abs(a.c - b.c) + Math.abs(a.r - b.r) === 1) {
          const ha = D.heroes.find(x => x.id === a.heroId), hb = D.heroes.find(x => x.id === b.heroId);
          if (!ha || !hb) continue;
          const cb = D.getElemCombo(ha.elem, hb.elem);
          if (cb) {
            links.push({ c1: a.c, r1: a.r, c2: b.c, r2: b.r, cA: D.ELEMENTS[ha.elem].color, cB: D.ELEMENTS[hb.elem].color, combo: cb });
            comboMap.get(a.uid).push(cb);
            comboMap.get(b.uid).push(cb);
            if (!seenComboIds.has(cb.id)) { seenComboIds.add(cb.id); activeCombos.push(cb); }
          }
        }
      }
    }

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

    board.comboLinks = links;
    board.activeCombos = activeCombos;
    board.activeBonds = activeBonds;
    board.bondedUids = bondedUids;
    board.unitComboMap = comboMap;
    board.unitBondMap = bondMap;
  }

  function detectWeakestElement(board) {
    let worstElem = null, worstScore = -1;
    for (const el of D.ELEM_CYCLE) {
      const rec = board.elemDmgStats[el] || { weak: 0, leaks: 0 };
      const sc = rec.leaks * 100 + rec.weak;
      if (sc > worstScore && sc > 0) { worstScore = sc; worstElem = el; }
    }
    if (worstElem) return worstElem;
    const myElems = new Set(board.units.filter(u => !u.isSupport).map(u => {
      const h = D.heroes.find(x => x.id === u.heroId); return h ? h.elem : null;
    }).filter(Boolean));
    for (const el of D.ELEM_CYCLE) {
      const counter = Object.values(D.ELEMENTS).find(x => x.beats === el);
      if (counter && !myElems.has(counter.id)) return el;
    }
    return (board.curWaveDef && board.curWaveDef.elem) || "ice";
  }

  function computeVillageProsperity(save) {
    let score = 0;
    for (const b of (save.buildings || [])) {
      const def = D.buildings.find(x => x.id === b.id);
      if (def) score += (def.prosperity || 20) * (1 + ((b.lv || 1) - 1) * 0.45);
    }
    for (const decId of (save.villageDecors || [])) {
      const dec = (D.VILLAGE_DECORS || []).find(d => d.id === decId);
      if (dec) score += dec.pros || 0;
    }
    for (const val of Object.values(save.villageTiles || {})) {
      const br = D.VILLAGE_BRUSHES.find(x => x.kind === "tile" && x.val === val);
      if (br) score += br.pros || 0;
    }
    for (const val of Object.values(save.villageProps || {})) {
      const br = D.VILLAGE_BRUSHES.find(x => x.kind === "prop" && x.val === val);
      if (br) score += br.pros || 0;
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
      comboCapAdd: 0, comboDmgAdd: 0, rageMul: 0, demonDurAdd: 0, airDmgAdd: 0,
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
    isDrumTile, isNearDrum, sortHeroesByRole,
    getEquipStats, formatEquipStatsLine, getItemHolder, scoreEquipForHero,
    getTalentStats, getHeroFullStats, rangeBadgeText,
    recomputeBoardSynergies, detectWeakestElement, computeVillageProsperity,
    encodeLordGift, decodeLordGift,
    getRunCardMods, sortTargetsByMode
  };
})();
