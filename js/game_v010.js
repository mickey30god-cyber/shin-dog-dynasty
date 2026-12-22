(function () {
  const D = window.SHIN_DATA;
  const DAY_SEC = 360; // 現實 6 分鐘 = 犬村 1 天

  function freshState() {
    return {
      res: { gold: 260, wood: 80, meat: 60, iron: 20, fur: 0 },
      stageIdx: 0,
      wave: 0,
      hp: 20,
      units: [], // { uid, heroId, c, r, isSupport, slotIdx, demon, hp, maxHp, cdTimer, ghostHp, healFlash, soldier: { active, kind, hp, maxHp, life, maxLife, returning, x, y } | null }
      enemies: [], // { id, pathIdx, hp, maxHp, ghostHp, speed, shield, armor, isBoss }
      fxTexts: [],
      buildings: [
        { id: "hall", x: 8, y: 8, lv: 1, pending: 0 },
        { id: "bbq", x: 12, y: 8, lv: 1, pending: 0 }
      ],
      dogsVillage: D.heroes.slice(0, 5).map((h, i) => ({
        heroId: h.id, x: 9 + i, y: 12, vx: (i % 2 ? 1 : -1) * 0.4, vy: 0,
        fightTimer: 0, demonAfterglow: 0, bubble: "剛搬進犬村！"
      })),
      villageLogs: ["歡迎來到《真•犬國無雙》v0.1.0，建築已預留最終格數，犬武將自動入住中。"],
      daySec: 60,
      talents: {},
      storyIdx: 0,
      selectedHeroId: D.heroes[0].id,
      selectedUnitUid: null,
      running: false,
      spawnLeft: 0,
      spawnTimer: 0
    };
  }

  let state = loadState();
  let currentView = "march";
  let lastTs = performance.now();

  function loadState() {
    try {
      const raw = localStorage.getItem(D.storageKey);
      if (raw) return Object.assign(freshState(), JSON.parse(raw));
    } catch (e) {}
    return freshState();
  }
  function saveState() {
    try { localStorage.setItem(D.storageKey, JSON.stringify(state)); } catch (e) {}
  }
  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2200);
  }
  function pushLog(msg) {
    state.villageLogs.unshift(msg);
    state.villageLogs = state.villageLogs.slice(0, 25);
  }

  function getTalentBonus(heroId) {
    const arr = state.talents[heroId] || [];
    return {
      dmgMul: 1 + arr.filter(k => k.endsWith("a")).length * 0.12,
      cdMul: Math.max(0.55, 1 - arr.filter(k => k.endsWith("b")).length * 0.08),
      demonBonus: arr.filter(k => k.endsWith("c")).length * 0.15
    };
  }

  function autoAssignDogs() {
    for (const dog of state.dogsVillage) {
      const h = D.heroes.find(x => x.id === dog.heroId);
      if (!h) continue;
      const match = state.buildings.find(b => b.id === h.favBuilding) || state.buildings[0];
      if (match) dog.home = match.id;
    }
  }

  function getDayPhase() {
    const p = (state.daySec % DAY_SEC) / DAY_SEC;
    if (p < 0.17) return { label: "🌅 清晨", tint: "rgba(255,214,150,0.08)", mode: "morning" };
    if (p < 0.58) return { label: "☀️ 白天", tint: "rgba(0,0,0,0)", mode: "day" };
    if (p < 0.75) return { label: "🌇 黃昏開飯", tint: "rgba(255,120,55,0.16)", mode: "dinner" };
    return { label: "🌙 深夜", tint: "rgba(16,28,72,0.42)", mode: "night" };
  }

  function renderTopRes() {
    const r = state.res;
    document.getElementById("resBar").innerHTML = [
      `💰 銅錢 ${Math.floor(r.gold)}`,
      `🪵 木材 ${Math.floor(r.wood)}`,
      `🍖 鮮肉 ${Math.floor(r.meat)}`,
      `🔩 玄鐵 ${Math.floor(r.iron)}`,
      `🐾 毛球 ${Math.floor(r.fur)}`
    ].map(t => `<span class="resChip">${t}</span>`).join("");
  }

  function renderRoster() {
    const el = document.getElementById("heroRoster");
    el.innerHTML = D.heroes.map(h => `
      <div class="shopItem">
        <div>
          <b>${h.name}</b> <small>(${h.role}·${h.element})</small><br>
          <small>帶兵：${h.soldier} · 魔化：${h.demon ? "有" : "無"}</small>
        </div>
        <button class="btn" data-pick="${h.id}">選 💰${h.cost}</button>
      </div>
    `).join("");
    el.querySelectorAll("[data-pick]").forEach(b => {
      b.onclick = () => {
        state.selectedHeroId = b.dataset.pick;
        toast("已選取 " + D.heroes.find(x => x.id === state.selectedHeroId).name + "，點高台或帥帳席部署");
        renderRoster();
      };
    });
  }

  function renderCampSlots() {
    const bar = document.getElementById("campBar");
    bar.innerHTML = [0, 1, 2].map(idx => {
      const u = state.units.find(x => x.isSupport && x.slotIdx === idx);
      if (!u) return `<div class="campSlot" data-camp="${idx}">👑 帥帳席 #${idx + 1}<br><small>點此放入輔助主公（不佔高台）</small></div>`;
      const h = D.heroes.find(x => x.id === u.heroId);
      const s = u.soldier && u.soldier.active ? (u.soldier.returning ? "下班回營中" : "巡邏中") : "待命";
      return `<div class="campSlot" data-camp="${idx}"><b>👑 ${h.name}</b><br><small>${h.soldier}：${s}</small></div>`;
    }).join("");
    bar.querySelectorAll("[data-camp]").forEach(el => {
      el.onclick = () => placeHeroAtCamp(Number(el.dataset.camp));
    });
  }

  function placeHeroAtCamp(slotIdx) {
    const h = D.heroes.find(x => x.id === state.selectedHeroId);
    if (!h || !h.isSupport) { toast("帥帳席只收輔助主公（如劉備、曹操）"); return; }
    if (state.res.gold < h.cost) { toast("銅錢不足"); return; }
    state.res.gold -= h.cost;
    const old = state.units.findIndex(x => x.isSupport && x.slotIdx === slotIdx);
    if (old !== -1) state.units.splice(old, 1);
    state.units.push({
      uid: Date.now() + Math.random(), heroId: h.id, isSupport: true, slotIdx,
      demon: false, hp: 500, maxHp: 500, ghostHp: 500, healFlash: 0, cdTimer: 0.6, soldier: null
    });
    saveState(); renderAll();
  }

  function placeHeroAtGrid(c, r) {
    const st = D.stages[state.stageIdx];
    if (st.path.some(([pc, pr]) => pc === c && pr === r)) { toast("路面保留給犬兵與敵軍，武將請站高台"); return; }
    const existing = state.units.find(u => !u.isSupport && u.c === c && u.r === r);
    if (existing) {
      existing.demon = !existing.demon;
      toast((existing.demon ? "🩸 切換魔化：" : "🛡️ 切換常態：") + D.heroes.find(x => x.id === existing.heroId).name);
      saveState(); renderAll(); return;
    }
    const h = D.heroes.find(x => x.id === state.selectedHeroId);
    if (!h || h.isSupport) { toast("請先選一位攻擊武將（非輔助）"); return; }
    if (state.res.gold < h.cost) { toast("銅錢不足"); return; }
    state.res.gold -= h.cost;
    state.units.push({
      uid: Date.now() + Math.random(), heroId: h.id, c, r, isSupport: false,
      demon: false, hp: 400, maxHp: 400, ghostHp: 400, healFlash: 0, cdTimer: 0.2, soldier: null
    });
    saveState(); renderAll();
  }

  function spawnSoldierForUnit(u) {
    const st = D.stages[state.stageIdx];
    const h = D.heroes.find(x => x.id === u.heroId);
    if (!h) return;
    const startIdx = u.isSupport ? st.path.length - 1 : Math.min(st.path.length - 2, Math.max(1, u.c * 3));
    const [pc, pr] = st.path[startIdx];
    u.soldier = {
      active: true, kind: h.soldier, pathIdx: startIdx,
      x: pc * 100 + 50, y: pr * 100 + 50,
      hp: u.isSupport ? 999 : 340, maxHp: u.isSupport ? 999 : 340,
      life: 14, maxLife: 14, returning: false, blockTargetId: null
    };
  }

  function drawHpBar(ctx, x, y, w, hp, maxHp, ghostHp, healFlash, shield) {
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const gRatio = Math.max(0, Math.min(1, ghostHp / Math.max(1, maxHp)));
    ctx.fillStyle = "#181412"; ctx.fillRect(x, y, w, 7);
    ctx.fillStyle = "#ff9b3d"; ctx.fillRect(x, y, w * gRatio, 7); // 亮橘延遲殘影
    ctx.fillStyle = healFlash > 0 ? "#4dff9e" : "#e34b4b"; ctx.fillRect(x, y, w * ratio, 7); // 補血翠綠湧升
    if (shield > 0) { ctx.strokeStyle = "#66e0ff"; ctx.lineWidth = 1.6; ctx.strokeRect(x - 1, y - 1, w + 2, 9); }
  }

  function drawMarch() {
    const cv = document.getElementById("marchCanvas");
    const ctx = cv.getContext("2d");
    const st = D.stages[state.stageIdx];
    const cell = 100;
    ctx.clearRect(0, 0, cv.width, cv.height);

    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 7; c++) {
        const isPath = st.path.some(([pc, pr]) => pc === c && pr === r);
        ctx.fillStyle = isPath ? "#4a4338" : ((r + c) % 2 === 0 ? "#243028" : "#29362d");
        ctx.fillRect(c * cell, r * cell, cell, cell);
        ctx.strokeStyle = "rgba(255,244,214,0.12)";
        ctx.strokeRect(c * cell, r * cell, cell, cell);
      }
    }

    for (const u of state.units) {
      if (u.isSupport) continue;
      const h = D.heroes.find(x => x.id === u.heroId);
      const x = u.c * cell + 50, y = u.r * cell + 50;
      ctx.fillStyle = u.demon ? "#4b1622" : "#1c4a38";
      ctx.beginPath(); ctx.arc(x, y, 32, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = u.demon ? "#ff4d6d" : "#ffd866"; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center";
      ctx.fillText((u.demon ? "🩸" : "") + h.name.split("・")[1], x, y + 4);
      drawHpBar(ctx, x - 30, y - 42, 60, u.hp, u.maxHp, u.ghostHp, u.healFlash, 0);

      const s = u.soldier;
      if (s && s.active) {
        ctx.fillStyle = s.returning ? "#8e99a8" : "#3a7ca5";
        ctx.fillRect(s.x - 16, s.y - 16, 32, 32);
        ctx.fillStyle = "#fff"; ctx.font = "11px sans-serif";
        ctx.fillText(s.returning ? "下班" : "兵", s.x, s.y + 4);
      }
    }

    for (const u of state.units) {
      if (!u.isSupport || !u.soldier || !u.soldier.active) continue;
      const s = u.soldier;
      ctx.fillStyle = "#f2c94c";
      ctx.beginPath(); ctx.arc(s.x, s.y, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#1a1408"; ctx.font = "10px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(s.returning ? "返" : "勤", s.x, s.y + 3);
    }

    for (const e of state.enemies) {
      const [pc, pr] = st.path[Math.min(st.path.length - 1, Math.floor(e.pathIdx))];
      const ex = pc * cell + 50, ey = pr * cell + 50;
      ctx.fillStyle = e.isBoss ? "#8b1e24" : "#6c4832";
      ctx.beginPath(); ctx.arc(ex, ey, e.isBoss ? 26 : 18, 0, Math.PI * 2); ctx.fill();
      drawHpBar(ctx, ex - 24, ey - 30, 48, e.hp, e.maxHp, e.ghostHp, 0, e.shield);
    }

    for (const f of state.fxTexts) {
      ctx.fillStyle = f.color; ctx.font = f.big ? "bold 16px sans-serif" : "12px sans-serif";
      ctx.textAlign = "center"; ctx.fillText(f.text, f.x, f.y);
    }
  }

  function stepMarch(dt) {
    const st = D.stages[state.stageIdx];
    if (state.running) {
      if (state.spawnLeft > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          state.spawnTimer = 0.85;
          const isBoss = state.spawnLeft === 1 && state.wave === st.waves.length;
          const maxHp = isBoss ? 1400 : 120 + state.wave * 35;
          state.enemies.push({
            id: Date.now() + Math.random(), pathIdx: 0, hp: maxHp, maxHp, ghostHp: maxHp,
            speed: isBoss ? 0.55 : 0.95, shield: isBoss ? 300 : (state.wave >= 2 ? 70 : 0), isBoss
          });
          state.spawnLeft--;
        }
      }
    }

    for (const u of state.units) {
      u.ghostHp += (u.hp - u.ghostHp) * Math.min(1, dt * 4);
      if (u.healFlash > 0) u.healFlash = Math.max(0, u.healFlash - dt);
      u.cdTimer -= dt;

      if (!u.soldier || !u.soldier.active) {
        if (state.running && u.cdTimer <= 0) {
          spawnSoldierForUnit(u);
          u.cdTimer = 18;
        }
      } else {
        const s = u.soldier;
        s.life -= dt;
        if (s.life <= 0) s.returning = true;
        if (!s.returning) {
          if (u.isSupport) {
            s.pathIdx = Math.max(0, s.pathIdx - dt * 1.3);
            for (const ally of state.units) {
              if (!ally.isSupport && ally.hp < ally.maxHp) {
                ally.hp = Math.min(ally.maxHp, ally.hp + 24 * dt);
                ally.healFlash = 0.25;
              }
            }
            if (Math.random() < dt * 0.35) state.res.gold += 3;
          } else {
            s.pathIdx = Math.min(st.path.length - 1, s.pathIdx + dt * 0.8);
          }
        } else {
          s.pathIdx = Math.min(st.path.length - 1, s.pathIdx + dt * 2.4);
          if (s.pathIdx >= st.path.length - 1) s.active = false;
        }
        const [sc, sr] = st.path[Math.floor(s.pathIdx)];
        s.x = sc * 100 + 50; s.y = sr * 100 + 50;
      }

      if (!u.isSupport && u.cdTimer <= 0) {
        const h = D.heroes.find(x => x.id === u.heroId);
        const tb = getTalentBonus(u.heroId);
        const inRange = state.enemies.filter(e => {
          const [pc, pr] = st.path[Math.floor(e.pathIdx)];
          return Math.hypot(pc - u.c, pr - u.r) <= h.rangeCells + 0.8;
        });
        if (inRange.length) {
          u.cdTimer = h.cd * tb.cdMul;
          const mult = (u.demon ? 1.55 + tb.demonBonus : 1) * tb.dmgMul;
          const targets = h.role === "群攻" ? inRange.slice(0, u.demon ? 6 : 4) : [inRange[0]];
          for (const t of targets) {
            let dmg = h.dmg * mult;
            if (t.shield > 0) {
              const sDmg = dmg * (h.role === "碎盾" ? 2.2 : 0.6);
              t.shield = Math.max(0, t.shield - sDmg);
            } else {
              t.hp -= dmg;
            }
            state.fxTexts.push({ x: st.path[Math.floor(t.pathIdx)][0] * 100 + 50, y: st.path[Math.floor(t.pathIdx)][1] * 100 + 25, text: "-" + Math.round(dmg), color: u.demon ? "#ff6b81" : "#ffe082", big: dmg > 65, life: 0.65 });
          }
        }
      }
    }

    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      e.ghostHp += (e.hp - e.ghostHp) * Math.min(1, dt * 4);
      const [ec, er] = st.path[Math.floor(e.pathIdx)];
      const blocked = state.units.some(u => !u.isSupport && u.soldier && u.soldier.active && !u.soldier.returning && u.soldier.kind === "重盾犬" && Math.hypot(u.soldier.x - (ec * 100 + 50), u.soldier.y - (er * 100 + 50)) < 55);
      if (!blocked) e.pathIdx += e.speed * dt;
      if (e.hp <= 0) {
        state.res.gold += e.isBoss ? 80 : 12;
        state.enemies.splice(i, 1);
      } else if (e.pathIdx >= st.path.length - 1) {
        state.hp = Math.max(0, state.hp - (e.isBoss ? 5 : 1));
        state.enemies.splice(i, 1);
      }
    }

    if (state.running && state.spawnLeft === 0 && state.enemies.length === 0) {
      state.running = false;
      if (state.wave >= st.waves.length) {
        state.res.wood += st.wood; state.res.meat += st.meat; state.res.iron += st.iron;
        for (const u of state.units) if (u.demon) {
          const dog = state.dogsVillage.find(d => d.heroId === u.heroId);
          if (dog) { dog.demonAfterglow = 30; dog.bubble = "魔化餘韻！見人就想打架！"; }
        }
        toast(`出征凱旋！帶回 🪵${st.wood} 🍖${st.meat} 🔩${st.iron}`);
        pushLog(`出征通關 ${st.name}，帶回 🪵${st.wood} 🍖${st.meat} 🔩${st.iron}。`);
        state.wave = 0; state.hp = 20;
      } else {
        toast(`第 ${state.wave} 波守住！`);
      }
      saveState();
    }
  }

  function drawVillage() {
    const cv = document.getElementById("villageCanvas");
    const ctx = cv.getContext("2d");
    const tile = 38;
    ctx.clearRect(0, 0, cv.width, cv.height);

    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        const unlocked = x >= 5 && x < 15 && y >= 5 && y < 15;
        ctx.fillStyle = !unlocked ? "#1a1f1b" : ((x + y) % 2 === 0 ? "#364a38" : "#3f5540");
        ctx.fillRect(x * tile, y * tile, tile, tile);
        ctx.strokeStyle = "rgba(0,0,0,0.22)";
        ctx.strokeRect(x * tile, y * tile, tile, tile);
      }
    }

    for (const b of state.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      ctx.fillStyle = "rgba(224,178,76,0.22)";
      ctx.fillRect(b.x * tile, b.y * tile, def.w * tile, def.h * tile);
      ctx.strokeStyle = "#ffd866"; ctx.lineWidth = 2;
      ctx.strokeRect(b.x * tile, b.y * tile, def.w * tile, def.h * tile);
      ctx.fillStyle = "#fff"; ctx.font = "bold 12px sans-serif";
      ctx.fillText(`${def.name} Lv.${b.lv}`, b.x * tile + 6, b.y * tile + 18);
    }

    for (const dog of state.dogsVillage) {
      const h = D.heroes.find(x => x.id === dog.heroId);
      const px = dog.x * tile + tile / 2, py = dog.y * tile + tile / 2;
      ctx.fillStyle = dog.fightTimer > 0 ? "#ff6b6b" : (dog.demonAfterglow > 0 ? "#9b59b6" : "#f5e6c8");
      ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "10px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(h.name.split("・")[1], px, py - 14);
    }

    const phase = getDayPhase();
    if (phase.tint !== "rgba(0,0,0,0)") {
      ctx.fillStyle = phase.tint;
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
    document.getElementById("dayCycleLabel").textContent = `${phase.label} · 現實 6 分鐘＝1 天`;
  }

  function stepVillage(dt) {
    state.daySec += dt;
    autoAssignDogs();
    for (const b of state.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      b.pending += (def.yieldPerMin * b.lv / 60) * dt;
    }
    for (let i = 0; i < state.dogsVillage.length; i++) {
      const a = state.dogsVillage[i];
      if (a.demonAfterglow > 0) a.demonAfterglow = Math.max(0, a.demonAfterglow - dt);
      if (a.fightTimer > 0) { a.fightTimer -= dt; continue; }
      a.x = Math.max(5.3, Math.min(14.3, a.x + a.vx * dt));
      if (a.x <= 5.4 || a.x >= 14.2) a.vx *= -1;
      for (let j = i + 1; j < state.dogsVillage.length; j++) {
        const b = state.dogsVillage[j];
        const ha = D.heroes.find(x => x.id === a.heroId);
        const hb = D.heroes.find(x => x.id === b.heroId);
        const clash = (ha.rival === hb.id || hb.rival === ha.id || a.demonAfterglow > 0);
        if (clash && Math.hypot(a.x - b.x, a.y - b.y) < 0.7 && Math.random() < dt * 0.08) {
          a.fightTimer = b.fightTimer = 4;
          state.res.fur += 2;
          pushLog(`💥 ${ha.name} 與 ${hb.name} 在犬村打架，掉出 🐾+2 毛球！`);
          toast(`💥 ${ha.name} vs ${hb.name} 打架掉毛球！`);
        }
      }
    }
  }

  function renderBuildShop() {
    const el = document.getElementById("buildShop");
    el.innerHTML = D.buildings.map(def => {
      const owned = state.buildings.find(b => b.id === def.id);
      return `<div class="shopItem">
        <div><b>${def.name}</b> (${def.w}×${def.h})<br><small>產 ${def.resKey} · 🪵${def.wood} 🍖${def.meat}</small></div>
        <button class="btn" data-b="${def.id}">${owned ? "升 Lv." + (owned.lv + 1) : "建造"}</button>
      </div>`;
    }).join("");
    el.querySelectorAll("[data-b]").forEach(btn => {
      btn.onclick = () => {
        const def = D.buildings.find(x => x.id === btn.dataset.b);
        const ex = state.buildings.find(b => b.id === def.id);
        const costW = ex ? def.wood * ex.lv : def.wood;
        const costM = ex ? def.meat * ex.lv : def.meat;
        if (state.res.wood < costW || state.res.meat < costM) { toast("木材或鮮肉不足"); return; }
        state.res.wood -= costW; state.res.meat -= costM;
        if (ex) { ex.lv++; toast(`${def.name} 升至 Lv.${ex.lv}`); }
        else {
          const spot = [
            [6, 6], [11, 6], [6, 11], [11, 11]
          ].find(([x, y]) => !state.buildings.some(b => b.x === x && b.y === y)) || [8, 11];
          state.buildings.push({ id: def.id, x: spot[0], y: spot[1], lv: 1, pending: 0 });
          toast(`蓋好 ${def.name}，犬武將自動入住中！`);
        }
        autoAssignDogs(); saveState(); renderAll();
      };
    });
    document.getElementById("villageLog").innerHTML = state.villageLogs.map(x => `<div>• ${x}</div>`).join("");
  }

  function renderTalent() {
    const el = document.getElementById("talentBody");
    el.innerHTML = D.heroes.map(h => {
      const picked = state.talents[h.id] || [];
      const nodes = ["root", "b1", "b2", "b3", "c1", "c2", "c3", "u1", "u2"].map((nid, idx) => {
        const on = picked.includes(nid);
        return `<button class="nodeBtn ${on ? "on" : ""}" data-th="${h.id}" data-tn="${nid}">#${idx + 1} ${nid} ${on ? "✓" : "🍖20"}</button>`;
      }).join("");
      return `<div class="heroTalentCard"><b>${h.name}</b> <small>${h.role}·${h.element}</small><div class="nodeGrid">${nodes}</div></div>`;
    }).join("");
    el.querySelectorAll("[data-th]").forEach(btn => {
      btn.onclick = () => {
        const hid = btn.dataset.th, nid = btn.dataset.tn;
        state.talents[hid] = state.talents[hid] || [];
        if (state.talents[hid].includes(nid)) { toast("已點亮"); return; }
        if (state.res.meat < 20) { toast("鮮肉不足 20"); return; }
        state.res.meat -= 20;
        state.talents[hid].push(nid);
        saveState(); renderAll();
      };
    });
  }

  function renderStory() {
    const s = D.storySlides[state.storyIdx % D.storySlides.length];
    document.getElementById("storyBox").innerHTML = `
      <img class="storyArt" src="${s.art}" alt="過場動畫">
      <div class="storyCaption">${s.text}</div>
      <button id="btnNextSlide" class="btn primary">下一幕</button>
    `;
    document.getElementById("btnNextSlide").onclick = () => { state.storyIdx++; renderStory(); };
  }

  function renderGlossary() {
    document.getElementById("glossaryList").innerHTML = D.terms.map(t => `
      <div class="glossCard"><h4>${t.name}</h4><div>${t.desc}</div></div>
    `).join("");
  }

  function renderAll() {
    renderTopRes(); renderRoster(); renderCampSlots(); renderBuildShop(); renderTalent(); renderStory(); renderGlossary();
  }

  document.querySelectorAll(".tabBtn").forEach(btn => {
    btn.onclick = () => {
      currentView = btn.dataset.view;
      document.querySelectorAll(".tabBtn").forEach(b => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".viewPanel").forEach(p => p.classList.toggle("active", p.id === "view" + currentView[0].toUpperCase() + currentView.slice(1)));
    };
  });

  document.getElementById("marchCanvas").onclick = (ev) => {
    const cv = ev.currentTarget;
    const rect = cv.getBoundingClientRect();
    const c = Math.floor(((ev.clientX - rect.left) / rect.width) * 7);
    const r = Math.floor(((ev.clientY - rect.top) / rect.height) * 10);
    placeHeroAtGrid(c, r);
  };

  document.getElementById("btnWave").onclick = () => {
    const st = D.stages[state.stageIdx];
    if (state.running) return;
    state.wave++;
    state.spawnLeft = st.waves[(state.wave - 1) % st.waves.length];
    state.spawnTimer = 0.2;
    state.running = true;
    toast(`啟動第 ${state.wave} 波`);
  };
  document.getElementById("btnStageSwitch").onclick = () => {
    state.stageIdx = (state.stageIdx + 1) % D.stages.length;
    state.wave = 0; state.enemies = []; state.running = false;
    const st = D.stages[state.stageIdx];
    document.getElementById("stageTitle").textContent = st.name;
    document.getElementById("stageDesc").textContent = st.desc;
    drawMarch();
  };
  document.getElementById("btnResetSave").onclick = () => {
    localStorage.removeItem(D.storageKey);
    state = freshState();
    saveState(); renderAll();
    toast("已建立全新 v0.1.0 存檔（舊版完全不受影響）");
  };
  document.getElementById("btnClaimAll").onclick = () => {
    let got = 0;
    for (const b of state.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      const amt = Math.floor(b.pending);
      if (amt > 0) { state.res[def.resKey] = (state.res[def.resKey] || 0) + amt; b.pending -= amt; got += amt; }
    }
    saveState(); renderAll();
    toast(got ? `收成 ${got} 份資源` : "還在累積中");
  };
  document.getElementById("btnSkipPhase").onclick = () => { state.daySec += 95; drawVillage(); };
  document.getElementById("btnTriggerEvent").onclick = () => {
    const dog = state.dogsVillage[0];
    if (!dog) return;
    dog.bubble = "卡卡西通靈之術！帶走 12 秒，留替身木頭人！";
    state.res.wood += 12;
    pushLog("🍥 卡卡西通靈之術觸發，帶回 🪵+12 外派委託金。");
    saveState(); renderBuildShop();
    toast("🍥 卡卡西亂入！帶回 🪵+12");
  };
  document.getElementById("btnRefundTalent").onclick = () => {
    let refund = 0;
    for (const k of Object.keys(state.talents)) { refund += (state.talents[k] || []).length * 20; state.talents[k] = []; }
    state.res.meat += refund; saveState(); renderAll();
    toast(`已退還 🍖 ${refund}`);
  };
  document.getElementById("btnReplayPrologue").onclick = () => { state.storyIdx = 0; renderStory(); };

  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    stepMarch(dt);
    stepVillage(dt);
    for (let i = state.fxTexts.length - 1; i >= 0; i--) {
      state.fxTexts[i].y -= 28 * dt; state.fxTexts[i].life -= dt;
      if (state.fxTexts[i].life <= 0) state.fxTexts[i].splice ? null : state.fxTexts.splice(i, 1);
    }
    if (currentView === "march") drawMarch();
    if (currentView === "village") drawVillage();
    renderTopRes();
    requestAnimationFrame(loop);
  }

  autoAssignDogs();
  renderAll();
  requestAnimationFrame(loop);
})();
