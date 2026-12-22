(function () {
  const D = window.SHIN_DATA;
  const GFX = window.SHIN_BOARD_GFX;
  const VIL = window.SHIN_VILLAGE;
  const UI = window.SHIN_UI;

  function makeBoard() {
    return {
      hp: 20, gold: 280, wave: 0, running: false, spawnLeft: 0, spawnTimer: 0,
      units: [], enemies: [], beams: [], fxTexts: []
    };
  }

  function freshSave() {
    return {
      res: { wood: 80, meat: 75, iron: 24, fur: 0 },
      stageIdx: 0,
      buildings: [
        { id: "hall", x: 8, y: 7, lv: 1, pending: 4 },
        { id: "bbq", x: 11, y: 7, lv: 1, pending: 6 }
      ],
      dogsVillage: D.heroes.slice(0, 6).map((h, i) => ({
        heroId: h.id, x: 6 + i * 1.4, y: 11 + (i % 2), vx: (i % 2 ? 0.5 : -0.5),
        fightTimer: 0, demonAfterglow: 0
      })),
      villageLogs: ["歡迎來到《真•犬國無雙》v0.1.2！已啟用滿版 2.5D 棋盤與零滑動召喚。"],
      daySec: 70,
      talents: {}
    };
  }

  let save = loadSave();
  let screen = "title"; // title | march | village
  let battleMode = "solo"; // solo | coop | pvp
  let speedMul = 1;
  let playerBoard = makeBoard();
  let partnerBoard = makeBoard();
  let selCell = null;
  let lastLayout = null;
  let storyIdx = 0;
  let talentHeroId = D.heroes[0].id;
  let lastTs = performance.now();
  let timeSec = 0;

  function loadSave() {
    try {
      const raw = localStorage.getItem(D.storageKey);
      if (raw) return Object.assign(freshSave(), JSON.parse(raw));
    } catch (e) {}
    return freshSave();
  }
  function persist() {
    try { localStorage.setItem(D.storageKey, JSON.stringify(save)); } catch (e) {}
  }
  function pushLog(msg) {
    save.villageLogs.unshift(msg);
    save.villageLogs = save.villageLogs.slice(0, 24);
  }

  function getTalentStats(heroId) {
    const h = D.heroes.find(x => x.id === heroId);
    const picked = new Set(save.talents[heroId] || []);
    const out = { dmg: 0, spd: 0, crit: 0, targets: 0, solLife: 0, demonDmg: 0 };
    if (!h) return out;
    for (const n of h.tree) {
      if (!picked.has(n.id) || !n.fx) continue;
      for (const [k, v] of Object.entries(n.fx)) out[k] = (out[k] || 0) + v;
    }
    return out;
  }

  function enterView(targetScreen, targetBattleMode) {
    screen = targetScreen;
    if (targetBattleMode) setBattleMode(targetBattleMode, true);
    document.getElementById("titleScreen").classList.toggle("hidden", screen !== "title");
    document.getElementById("gameShell").classList.toggle("hidden", screen === "title");
    document.getElementById("stageMarch").classList.toggle("active", screen === "march");
    document.getElementById("stageVillage").classList.toggle("active", screen === "village");
    document.getElementById("btnGoMarch").classList.toggle("active", screen === "march");
    document.getElementById("btnGoVillage").classList.toggle("active", screen === "village");
    document.getElementById("marchSubModePill").classList.toggle("hidden", screen !== "march");
    UI.hidePopover();
    renderHudAndDocks();
  }

  function setBattleMode(mode, silent) {
    battleMode = mode;
    const wrap = document.getElementById("battleArenaWrap");
    wrap.className = "battleArenaWrap mode-" + mode;
    document.getElementById("partnerBoardPane").classList.toggle("hidden", mode === "solo");
    document.getElementById("versusStrip").classList.toggle("hidden", mode === "solo");
    document.getElementById("btnPvpSend").classList.toggle("hidden", mode !== "pvp");
    document.getElementById("partnerBadgeName").textContent = mode === "pvp" ? "🔥 對手・AI霸主" : "🤝 隊友・AI軍師";
    document.getElementById("vsModeTag").textContent = mode === "pvp" ? "🔥 雙人 PK 對決" : "🤝 雙人協力防線";
    document.getElementById("vsSubTag").textContent = mode === "pvp" ? "擊殺可送魔怪干擾對方" : "雙方輪流守線共討魔王";
    document.querySelectorAll(".smBtn").forEach(b => b.classList.toggle("active", b.dataset.bmode === mode));
    if (mode !== "solo" && partnerBoard.units.length === 0) seedPartnerBoard();
    if (!silent) UI.toast(mode === "solo" ? "切換至滿版單人出征" : (mode === "coop" ? "已切換雙人合作對稱版面" : "已切換雙人 PK 對決版面"));
    renderHudAndDocks();
  }

  function seedPartnerBoard() {
    partnerBoard = makeBoard();
    const st = D.stages[save.stageIdx];
    const pathSet = new Set(st.path.map(([c, r]) => `${c},${r}`));
    const spots = [];
    for (let r = 1; r < st.rows - 1; r++) {
      for (let c = 1; c < st.cols - 1; c++) {
        if (!pathSet.has(`${c},${r}`)) spots.push([c, r]);
      }
    }
    ["guanyu", "zhaoyun", "zhuge"].forEach((hid, idx) => {
      const sp = spots[(idx * 5) % spots.length];
      if (sp) partnerBoard.units.push({ uid: Math.random(), heroId: hid, c: sp[0], r: sp[1], lv: 1, isSupport: false, demon: false, hp: 400, maxHp: 400, ghostHp: 400, healFlash: 0, cdTimer: 0.2, solCd: 2, atkAnim: 0, soldier: null });
    });
  }

  function renderHudAndDocks() {
    const st = D.stages[save.stageIdx];
    const center = document.getElementById("hudCenterStats");
    if (screen === "march") {
      center.innerHTML = `
        <span class="statPill">${st.shortName} W${playerBoard.wave}/${st.waves.length}</span>
        <span class="statPill hp">❤️${playerBoard.hp}</span>
        <span class="statPill gold">💰${Math.floor(playerBoard.gold)}</span>
      `;
    } else {
      center.innerHTML = `
        <span class="statPill">🪵${Math.floor(save.res.wood)}</span>
        <span class="statPill">🍖${Math.floor(save.res.meat)}</span>
        <span class="statPill">🔩${Math.floor(save.res.iron)}</span>
        <span class="statPill gold">🐾${Math.floor(save.res.fur)}</span>
      `;
    }

    // 底部 3 格獨立帥帳輔助席
    const campEl = document.getElementById("dockCampGroup");
    campEl.innerHTML = [0, 1, 2].map(idx => {
      const u = playerBoard.units.find(x => x.isSupport && x.slotIdx === idx);
      if (!u) return `<button class="campChip" data-camp="${idx}" type="button"><b>👑帥帳${idx + 1}</b><small>點放輔助</small></button>`;
      const h = D.heroes.find(x => x.id === u.heroId);
      const stTxt = u.soldier && u.soldier.active ? (u.soldier.returning ? "下班中" : "巡邏中") : "待命";
      return `<button class="campChip filled" data-camp="${idx}" type="button"><b>👑${h.name}</b><small>${stTxt}</small></button>`;
    }).join("");
    campEl.querySelectorAll("[data-camp]").forEach(btn => {
      btn.onclick = (ev) => openCampPopover(Number(btn.dataset.camp), ev.currentTarget);
    });

    document.getElementById("dockStageName").textContent = st.shortName;
    const wBtn = document.getElementById("btnWaveStart");
    wBtn.classList.toggle("busy", playerBoard.running);
    document.getElementById("dwTopTxt").textContent = playerBoard.running ? `⚔️ 激戰 W${playerBoard.wave}` : `⚔️ 第 ${Math.min(st.waves.length, playerBoard.wave + 1)} 波`;
    document.getElementById("dwSubTxt").textContent = playerBoard.running ? `剩 ${playerBoard.enemies.length + playerBoard.spawnLeft} 敵` : "點高台直接點將";

    document.getElementById("playerBadgeStat").textContent = `❤️ ${playerBoard.hp} · ${playerBoard.units.filter(u => !u.isSupport).length}將`;
    document.getElementById("partnerBadgeStat").textContent = `❤️ ${partnerBoard.hp} · ${partnerBoard.units.filter(u => !u.isSupport).length}將`;
  }

  // ==================== 零滑動「原地彈出」點將輪盤 & 帥帳點選 ====================
  function openCellPopover(c, r, px, py) {
    const stageEl = document.getElementById("playerCanvasStage");
    const existing = playerBoard.units.find(u => !u.isSupport && u.c === c && u.r === r);
    if (existing) {
      const h = D.heroes.find(x => x.id === existing.heroId);
      const upCost = 65 + existing.lv * 45;
      const html = `
        <div class="popHead">
          <span>${h.fullName} · Lv.${existing.lv} (${h.role}/${h.elem})</span>
          <button class="popClose" id="btnPopClose" type="button">✕</button>
        </div>
        <div style="font-size:11px;color:#b6aa92">帶兵：${h.soldier}（時間到沿路下班）｜${existing.demon ? "🩸目前為魔化型態" : "🛡️目前為常態"}</div>
        <div class="popUnitActions">
          <button class="popActBtn up" id="popUp" type="button"><span>⬆️ 升等</span><small>💰${upCost}</small></button>
          <button class="popActBtn demon" id="popDemon" type="button"><span>🩸 ${existing.demon ? "解除魔化" : "啟動魔化"}</span><small>戰力質變</small></button>
          <button class="popActBtn sell" id="popSell" type="button"><span>↩️ 撤退</span><small>+💰${Math.round(h.cost * 0.7)}</small></button>
        </div>
      `;
      UI.showPopoverAt(stageEl, px, py, html, (pop) => {
        pop.querySelector("#btnPopClose").onclick = () => { selCell = null; UI.hidePopover(); };
        pop.querySelector("#popUp").onclick = () => {
          if (playerBoard.gold < upCost) { UI.toast("銅錢不足"); return; }
          playerBoard.gold -= upCost; existing.lv++;
          UI.toast(`${h.name} 升至 Lv.${existing.lv}（局內純數值強化）`);
          UI.hidePopover(); selCell = null; renderHudAndDocks();
        };
        pop.querySelector("#popDemon").onclick = () => {
          existing.demon = !existing.demon;
          UI.toast(existing.demon ? `🩸 ${h.name} 魔化覺醒！攻擊暴漲` : `${h.name} 回歸常態`);
          UI.hidePopover(); selCell = null; renderHudAndDocks();
        };
        pop.querySelector("#popSell").onclick = () => {
          playerBoard.gold += Math.round(h.cost * 0.7);
          playerBoard.units = playerBoard.units.filter(u => u.uid !== existing.uid);
          UI.toast(`已撤退 ${h.name}`);
          UI.hidePopover(); selCell = null; renderHudAndDocks();
        };
      });
      return;
    }

    const fighters = D.heroes.filter(h => !h.isSupport);
    const html = `
      <div class="popHead">
        <span>⚔️ 高台點將（免滑動・可重複）</span>
        <button class="popClose" id="btnPopClose" type="button">✕</button>
      </div>
      <div class="popHeroGrid">
        ${fighters.map(h => `
          <button class="popHeroBtn ${playerBoard.gold < h.cost ? "poor" : ""}" data-sum="${h.id}" type="button">
            <span class="popAvatar" style="background:${h.color}">${h.name[0]}</span>
            <b>${h.name}</b>
            <span class="popRoleTag">${h.role}·${h.elem}</span>
            <small>💰${h.cost}</small>
          </button>
        `).join("")}
      </div>
    `;
    UI.showPopoverAt(stageEl, px, py, html, (pop) => {
      pop.querySelector("#btnPopClose").onclick = () => { selCell = null; UI.hidePopover(); };
      pop.querySelectorAll("[data-sum]").forEach(btn => {
        btn.onclick = () => {
          const h = D.heroes.find(x => x.id === btn.dataset.sum);
          if (playerBoard.gold < h.cost) { UI.toast("銅錢不足"); return; }
          playerBoard.gold -= h.cost;
          playerBoard.units.push({
            uid: Date.now() + Math.random(), heroId: h.id, c, r, lv: 1,
            isSupport: false, demon: false, hp: 420, maxHp: 420, ghostHp: 420,
            healFlash: 0, cdTimer: 0.15, solCd: 1.5, atkAnim: 0, soldier: null
          });
          UI.toast(`部署 ${h.fullName}！`);
          UI.hidePopover(); selCell = null; renderHudAndDocks();
        };
      });
    });
  }

  function openCampPopover(slotIdx) {
    const stageEl = document.getElementById("playerCanvasStage");
    const supports = D.heroes.filter(h => h.isSupport);
    const html = `
      <div class="popHead">
        <span>👑 帥帳輔助席 #${slotIdx + 1}（不佔高台位）</span>
        <button class="popClose" id="btnPopClose" type="button">✕</button>
      </div>
      <div class="popHeroGrid">
        ${supports.map(h => `
          <button class="popHeroBtn ${playerBoard.gold < h.cost ? "poor" : ""}" data-sup="${h.id}" type="button">
            <span class="popAvatar" style="background:${h.color}">👑</span>
            <b>${h.name}</b>
            <span class="popRoleTag">${h.soldier}</span>
            <small>💰${h.cost}</small>
          </button>
        `).join("")}
      </div>
    `;
    UI.showPopoverAt(stageEl, stageEl.clientWidth * 0.35, stageEl.clientHeight - 20, html, (pop) => {
      pop.querySelector("#btnPopClose").onclick = UI.hidePopover;
      pop.querySelectorAll("[data-sup]").forEach(btn => {
        btn.onclick = () => {
          const h = D.heroes.find(x => x.id === btn.dataset.sup);
          if (playerBoard.gold < h.cost) { UI.toast("銅錢不足"); return; }
          playerBoard.gold -= h.cost;
          playerBoard.units = playerBoard.units.filter(x => !(x.isSupport && x.slotIdx === slotIdx));
          playerBoard.units.push({
            uid: Date.now() + Math.random(), heroId: h.id, isSupport: true, slotIdx,
            lv: 1, demon: false, hp: 500, maxHp: 500, ghostHp: 500, healFlash: 0, cdTimer: 0.5, solCd: 1.2, soldier: null
          });
          UI.toast(`👑 ${h.fullName} 坐鎮帥帳，${h.soldier}待命！`);
          UI.hidePopover(); renderHudAndDocks();
        };
      });
    });
  }

  // 一鍵快捷召喚（免選格免滑動，直接落到離路最近的空高台！）
  function quickRandomSummon() {
    const cost = 80;
    if (playerBoard.gold < cost) { UI.toast("銅錢不足 💰80"); return; }
    const st = D.stages[save.stageIdx];
    const pathSet = new Set(st.path.map(([c, r]) => `${c},${r}`));
    const empties = [];
    for (let r = 0; r < st.rows; r++) {
      for (let c = 0; c < st.cols; c++) {
        if (pathSet.has(`${c},${r}`)) continue;
        if (playerBoard.units.some(u => !u.isSupport && u.c === c && u.r === r)) continue;
        // 優先靠近道路的好位子
        const nearRoad = st.path.some(([pc, pr]) => Math.abs(pc - c) + Math.abs(pr - r) === 1);
        empties.push({ c, r, prio: nearRoad ? 0 : 1 });
      }
    }
    if (!empties.length) { UI.toast("高台已滿編！"); return; }
    const pool = empties.filter(x => x.prio === 0);
    const chosen = (pool.length ? pool : empties)[Math.floor(Math.random() * (pool.length ? pool.length : empties.length))];
    const fighters = D.heroes.filter(h => !h.isSupport);
    const h = fighters[Math.floor(Math.random() * fighters.length)];
    playerBoard.gold -= cost;
    playerBoard.units.push({
      uid: Date.now() + Math.random(), heroId: h.id, c: chosen.c, r: chosen.r, lv: 1,
      isSupport: false, demon: false, hp: 420, maxHp: 420, ghostHp: 420,
      healFlash: 0, cdTimer: 0.15, solCd: 1.5, atkAnim: 0, soldier: null
    });
    UI.toast(`🎲 快捷召喚：${h.fullName} 降臨高台！`);
    renderHudAndDocks();
  }

  // ==================== 棋盤戰鬥推進（同時驅動我方＋雙人AI隊友/對手盤） ====================
  function spawnSoldier(board, u, stage) {
    const h = D.heroes.find(x => x.id === u.heroId);
    const ts = getTalentStats(u.heroId);
    const startIdx = u.isSupport ? stage.path.length - 1 : Math.min(stage.path.length - 2, Math.max(1, Math.floor((u.r / stage.rows) * (stage.path.length - 2))));
    u.soldier = {
      active: true, kind: h.soldier, pathIdx: startIdx,
      life: 14 + (ts.solLife || 0), returning: false, blockId: null
    };
  }

  function stepBoard(board, stage, dt, isPlayer) {
    if (board.running && board.spawnLeft > 0) {
      board.spawnTimer -= dt;
      if (board.spawnTimer <= 0) {
        board.spawnTimer = 0.78;
        const isBoss = board.spawnLeft === 1 && board.wave === stage.waves.length;
        const maxHp = isBoss ? 1800 : 135 + board.wave * 48;
        const maxShield = isBoss ? 420 : (board.wave >= 2 && board.spawnLeft % 3 === 0 ? 110 : 0);
        board.enemies.push({
          id: Math.random(), pathIdx: 0, hp: maxHp, maxHp, ghostHp: maxHp,
          shield: maxShield, maxShield, speed: isBoss ? 0.55 : 0.95,
          isBoss, isPvpSent: false, hitFlash: 0, hitShake: 0, stun: 0
        });
        board.spawnLeft--;
      }
    }

    const supportAtkAura = 1 + board.units.filter(u => u.isSupport).length * 0.12;

    for (const u of board.units) {
      u.ghostHp += (u.hp - u.ghostHp) * Math.min(1, dt * 4);
      if (u.healFlash > 0) u.healFlash = Math.max(0, u.healFlash - dt);
      if (u.atkAnim > 0) u.atkAnim = Math.max(0, u.atkAnim - dt * 3);

      // 每將限 1 隻犬兵，時間到沿路走回大門下班
      if (!u.soldier || !u.soldier.active) {
        if (board.running) {
          u.solCd -= dt;
          if (u.solCd <= 0) { spawnSoldier(board, u, stage); u.solCd = 16; }
        }
      } else {
        const s = u.soldier;
        s.life -= dt;
        if (s.life <= 0) s.returning = true;
        if (!s.returning) {
          if (u.isSupport) {
            s.pathIdx = Math.max(0, s.pathIdx - dt * 1.4);
            if (Math.random() < dt * 0.6) {
              board.gold += 3;
              for (const ally of board.units) if (!ally.isSupport) ally.healFlash = 0.28;
            }
          } else {
            s.pathIdx = Math.min(stage.path.length - 2, s.pathIdx + dt * 0.55);
          }
        } else {
          s.pathIdx = Math.min(stage.path.length - 1, s.pathIdx + dt * 2.6);
          if (s.pathIdx >= stage.path.length - 1) s.active = false;
        }
      }

      if (u.isSupport) continue;
      u.cdTimer -= dt;
      if (u.cdTimer <= 0 && board.enemies.length) {
        const h = D.heroes.find(x => x.id === u.heroId);
        const ts = isPlayer ? getTalentStats(u.heroId) : { dmg: 0, spd: 0, crit: 0, targets: 0, demonDmg: 0 };
        const inRng = board.enemies.filter(e => {
          const [ec, er] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
          return Math.hypot(ec - u.c, er - u.r) <= h.range + 0.35;
        });
        if (inRng.length) {
          u.cdTimer = h.cd / (1 + ts.spd + (u.demon ? 0.35 : 0));
          u.atkAnim = 1;
          const cnt = Math.max(1, (h.targets || 1) + (ts.targets || 0) + (u.demon && h.role === "群攻" ? 2 : 0));
          const list = inRng.sort((a, b) => b.pathIdx - a.pathIdx).slice(0, cnt);
          for (const e of list) {
            const crit = Math.random() < (0.16 + ts.crit + (u.demon ? 0.15 : 0));
            const dmgBase = h.dmg * (1 + (u.lv - 1) * 0.32 + ts.dmg) * supportAtkAura * (u.demon ? 1.55 + ts.demonDmg : 1);
            const finalDmg = Math.round(dmgBase * (crit ? 1.65 : 1));
            const [ec, er] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
            if (e.shield > 0) {
              const sMul = h.role === "碎盾" ? 2.2 : 0.45;
              e.shield = Math.max(0, e.shield - finalDmg * sMul);
              board.fxTexts.push({ cx: ec, cy: er, ox: (Math.random() - 0.5) * 14, oy: -18, text: (sMul > 1 ? "💎" : "") + "-" + Math.round(finalDmg * sMul), color: sMul > 1 ? "#6ef0ff" : "#9aa4ad", big: sMul > 1, life: 0.55 });
            } else {
              e.hp -= finalDmg;
              e.hitFlash = 0.12;
              if (crit || finalDmg >= 75) e.hitShake = 0.16;
              if (h.stun && Math.random() < h.stun) e.stun = 0.65;
              board.fxTexts.push({ cx: ec, cy: er, ox: (Math.random() - 0.5) * 18, oy: -18, text: (crit ? "⚡" : "-") + finalDmg, color: crit ? "#ffe066" : (u.demon ? "#ff6b8b" : "#fff2d6"), big: crit || u.demon, life: 0.6 });
            }
            board.beams.push({ c1: u.c, r1: u.r, c2: ec, r2: er, color: u.demon ? "#ff4c6d" : h.color, width: crit ? 4 : 2.5, life: 0.14, maxLife: 0.14 });
          }
        }
      }
    }

    for (let i = board.enemies.length - 1; i >= 0; i--) {
      const e = board.enemies[i];
      e.ghostHp += (e.hp - e.ghostHp) * Math.min(1, dt * 3.5);
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.hitShake > 0) e.hitShake -= dt;
      if (e.stun > 0) { e.stun -= dt; continue; }

      // 重盾犬只擋 1 隻
      let blocked = false;
      for (const u of board.units) {
        const s = u.soldier;
        if (!u.isSupport && s && s.active && !s.returning && s.kind === "重盾犬") {
          if ((!s.blockId || s.blockId === e.id) && Math.abs(s.pathIdx - e.pathIdx) < 0.55) {
            s.blockId = e.id; blocked = true; break;
          }
        }
      }
      if (!blocked) e.pathIdx += e.speed * dt;
      if (e.hp <= 0) {
        board.gold += e.isBoss ? 95 : 14;
        for (const u of board.units) if (u.soldier && u.soldier.blockId === e.id) u.soldier.blockId = null;
        board.enemies.splice(i, 1);
      } else if (e.pathIdx >= stage.path.length - 1) {
        board.hp = Math.max(0, board.hp - (e.isBoss ? 5 : 1));
        board.enemies.splice(i, 1);
      }
    }

    for (let i = board.beams.length - 1; i >= 0; i--) {
      board.beams[i].life -= dt;
      if (board.beams[i].life <= 0) board.beams.splice(i, 1);
    }
    for (let i = board.fxTexts.length - 1; i >= 0; i--) {
      board.fxTexts[i].oy -= 26 * dt;
      board.fxTexts[i].life -= dt;
      if (board.fxTexts[i].life <= 0) board.fxTexts.splice(i, 1);
    }

    if (board.running && board.spawnLeft === 0 && board.enemies.length === 0) {
      board.running = false;
      if (isPlayer) {
        if (board.wave >= stage.waves.length) {
          save.res.wood += stage.wood; save.res.meat += stage.meat; save.res.iron += stage.iron;
          for (const u of board.units) if (u.demon) {
            const dog = save.dogsVillage.find(d => d.heroId === u.heroId);
            if (dog) dog.demonAfterglow = 40;
          }
          UI.toast(`🏆 出征凱旋！帶回 🪵${stage.wood} 🍖${stage.meat} 🔩${stage.iron}`);
          pushLog(`出征通關【${stage.name}】，帶回 🪵${stage.wood} 🍖${stage.meat} 🔩${stage.iron}！`);
          board.wave = 0; board.hp = 20;
          persist();
        } else {
          UI.toast(`✅ 第 ${board.wave} 波守住！點高台補將或開下一波`);
        }
        renderHudAndDocks();
      }
    }
  }

  // ==================== 犬村邏輯（全自動入住 + 產出 + 恩怨打架） ====================
  function stepVillage(dt) {
    save.daySec += dt;
    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      if (def) b.pending += (def.rate * b.lv / 60) * dt;
    }
    for (let i = 0; i < save.dogsVillage.length; i++) {
      const a = save.dogsVillage[i];
      if (a.demonAfterglow > 0) a.demonAfterglow = Math.max(0, a.demonAfterglow - dt);
      if (a.fightTimer > 0) { a.fightTimer -= dt; continue; }
      a.x = Math.max(5.4, Math.min(14.3, a.x + a.vx * dt));
      if (a.x <= 5.5 || a.x >= 14.2) a.vx *= -1;
      for (let j = i + 1; j < save.dogsVillage.length; j++) {
        const b = save.dogsVillage[j];
        const ha = D.heroes.find(x => x.id === a.heroId);
        const hb = D.heroes.find(x => x.id === b.heroId);
        if ((ha.rival === hb.id || hb.rival === ha.id || a.demonAfterglow > 0) && Math.hypot(a.x - b.x, a.y - b.y) < 0.7 && Math.random() < dt * 0.08) {
          a.fightTimer = b.fightTimer = 4.2;
          save.res.fur += 2;
          const m = `💥 ${ha.name} 與 ${hb.name} 狹路開打，掉出 🐾+2 毛球！`;
          pushLog(m);
          document.getElementById("vfLogPill").textContent = m;
        }
      }
    }
  }

  function renderBuildDrawer() {
    const el = document.getElementById("buildDrawer");
    el.innerHTML = D.buildings.map(def => {
      const ex = save.buildings.find(b => b.id === def.id);
      const cw = ex ? def.wood * ex.lv : def.wood;
      const cm = ex ? def.meat * ex.lv : def.meat;
      return `<button class="bShopCard" data-bid="${def.id}" type="button">
        <b>${def.ico} ${def.name} ${ex ? `Lv.${ex.lv}→${ex.lv + 1}` : `(${def.w}×${def.h})`}</b>
        <small>${def.desc}</small>
        <small style="color:#ffe084">🪵${cw} 🍖${cm}</small>
      </button>`;
    }).join("");
    el.querySelectorAll("[data-bid]").forEach(btn => {
      btn.onclick = () => {
        const def = D.buildings.find(x => x.id === btn.dataset.bid);
        const ex = save.buildings.find(b => b.id === def.id);
        const cw = ex ? def.wood * ex.lv : def.wood;
        const cm = ex ? def.meat * ex.lv : def.meat;
        if (save.res.wood < cw || save.res.meat < cm) { UI.toast("木材或鮮肉不足，去出征贏點回來！"); return; }
        save.res.wood -= cw; save.res.meat -= cm;
        if (ex) { ex.lv++; UI.toast(`${def.name} 升至 Lv.${ex.lv}（佔格不變）`); }
        else {
          const spots = [[5,5],[12,5],[5,12],[12,12],[8,12]];
          const sp = spots.find(([x,y]) => !save.buildings.some(b => Math.abs(b.x - x) < 2 && Math.abs(b.y - y) < 2)) || [6, 12];
          save.buildings.push({ id: def.id, x: sp[0], y: sp[1], lv: 1, pending: 0 });
          UI.toast(`蓋好 ${def.name}！最適合的犬武將已自動入住`);
        }
        persist(); renderBuildDrawer(); renderHudAndDocks();
      };
    });
  }

  // ==================== 共用彈窗（9 節點真樹狀天賦 / 故事 / 名詞 / 設定） ====================
  function openTalentModal() {
    const h = D.heroes.find(x => x.id === talentHeroId) || D.heroes[0];
    const picked = new Set(save.talents[h.id] || []);
    const byId = Object.fromEntries(h.tree.map(n => [n.id, n]));
    const lines = [];
    for (const n of h.tree) {
      for (const r of n.req) {
        const p = byId[r];
        if (!p) continue;
        const lit = picked.has(n.id) && picked.has(p.id);
        lines.push(`<line x1="${p.x}%" y1="${p.y}%" x2="${n.x}%" y2="${n.y}%" stroke="${lit ? "#eab955" : "rgba(255,235,190,0.22)"}" stroke-width="${lit ? 3 : 1.6}"/>`);
      }
    }
    const html = `
      <div class="talentHeroTabs">
        ${D.heroes.map(x => `<button class="thTab ${x.id === h.id ? "active" : ""}" data-th="${x.id}" type="button">${x.name} (${(save.talents[x.id] || []).length}/9)</button>`).join("")}
      </div>
      <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center">
        <span><b>${h.fullName}</b> · ${h.role} · ${h.elem}（鮮肉：<b>🍖 ${Math.floor(save.res.meat)}</b>）</span>
        <button id="btnResetOneTal" class="mBtn" type="button">🔄 免費洗點</button>
      </div>
      <div class="treeBoard">
        <svg class="treeSvg" viewBox="0 0 100 100" preserveAspectRatio="none">${lines.join("")}</svg>
        ${h.tree.map(n => {
          const on = picked.has(n.id);
          const ok = !on && (!n.req.length || (n.reqAny ? n.req.some(r => picked.has(r)) : n.req.every(r => picked.has(r))));
          return `<button class="tNode ${on ? "on" : (ok ? "avail" : "locked")}" data-nid="${n.id}" style="left:${n.x}%;top:${n.y}%" type="button"><b>${n.name}</b><small>${on ? "✅已點" : `🍖${n.cost}`}</small></button>`;
        }).join("")}
      </div>
      <div style="margin-top:8px;font-size:12px;color:#b6aa92">💡 1→2→4→2 真樹狀分支，點亮即生效於出征戰場。</div>
    `;
    UI.openModal("🌳 外置 9 節點真天賦樹", html, (body) => {
      body.querySelectorAll("[data-th]").forEach(b => { b.onclick = () => { talentHeroId = b.dataset.th; openTalentModal(); }; });
      body.querySelectorAll("[data-nid]").forEach(b => {
        b.onclick = () => {
          const node = byId[b.dataset.nid];
          if (picked.has(node.id)) { UI.toast(`已生效：${node.desc}`); return; }
          const ok = !node.req.length || (node.reqAny ? node.req.some(r => picked.has(r)) : node.req.every(r => picked.has(r)));
          if (!ok) { UI.toast("請先點亮上層前置節點"); return; }
          if (save.res.meat < node.cost) { UI.toast(`鮮肉不足 🍖${node.cost}`); return; }
          save.res.meat -= node.cost;
          save.talents[h.id] = save.talents[h.id] || [];
          save.talents[h.id].push(node.id);
          persist(); UI.toast(`🌳 點亮【${node.name}】${node.desc}`);
          openTalentModal(); renderHudAndDocks();
        };
      });
      body.querySelector("#btnResetOneTal").onclick = () => {
        const cur = save.talents[h.id] || [];
        let ref = 0; cur.forEach(id => { if (byId[id]) ref += byId[id].cost; });
        save.res.meat += ref; save.talents[h.id] = [];
        persist(); UI.toast(`已全額退還 🍖${ref}`);
        openTalentModal(); renderHudAndDocks();
      };
    });
  }

  function openStoryModal() {
    const s = D.storySlides[storyIdx % D.storySlides.length];
    const html = `
      <div class="storyFrame"><img src="${s.art}" alt="${s.title}" onerror="this.style.display='none'"></div>
      <div style="font-weight:900;color:#eab955;margin-bottom:4px">${s.title}</div>
      <div class="storyCap">${s.text}</div>
      <div class="btnLine">
        <button id="btnStoryNext" class="mBtn jade" type="button">下一幕 ▶</button>
        <button id="btnStoryFirst" class="mBtn" type="button">重播序章</button>
      </div>
    `;
    UI.openModal("📖 《真•犬國無雙》故事過場", html, (body) => {
      body.querySelector("#btnStoryNext").onclick = () => { storyIdx++; openStoryModal(); };
      body.querySelector("#btnStoryFirst").onclick = () => { storyIdx = 0; openStoryModal(); };
    });
  }

  function openGlossaryModal() {
    const html = `
      <div class="glossGrid">${D.terms.map(t => `<div class="glossCard"><h4>${t.name}</h4><div>${t.desc}</div></div>`).join("")}</div>
      <div class="btnLine">
        <button id="btnModalReset" class="mBtn danger" type="button">🗑️ 重開全新存檔 (${D.storageKey})</button>
      </div>
    `;
    UI.openModal("📜 官方名詞總典與設定", html, (body) => {
      body.querySelector("#btnModalReset").onclick = () => {
        localStorage.removeItem(D.storageKey);
        save = freshSave(); playerBoard = makeBoard(); partnerBoard = makeBoard();
        persist(); UI.closeModal(); UI.toast("已重開 v0.1.2 全新獨立存檔"); renderHudAndDocks();
      };
    });
  }

  // ==================== 事件綁定 ====================
  document.getElementById("btnTitleSolo").onclick = () => enterView("march", "solo");
  document.getElementById("btnTitleCoop").onclick = () => enterView("march", "coop");
  document.getElementById("btnTitlePvp").onclick = () => enterView("march", "pvp");
  document.getElementById("btnTitleVillage").onclick = () => enterView("village");
  document.getElementById("btnBackTitle").onclick = () => enterView("title");
  document.getElementById("btnGoMarch").onclick = () => enterView("march");
  document.getElementById("btnGoVillage").onclick = () => enterView("village");
  document.getElementById("btnCloseModal").onclick = UI.closeModal;
  document.getElementById("modalOverlay").onclick = (e) => { if (e.target.id === "modalOverlay") UI.closeModal(); };

  document.querySelectorAll("[data-open-modal]").forEach(btn => {
    btn.onclick = () => {
      const m = btn.dataset.openModal;
      if (m === "talent") openTalentModal();
      else if (m === "story") openStoryModal();
      else openGlossaryModal();
    };
  });
  document.getElementById("btnTitleSettings").onclick = openGlossaryModal;
  document.querySelectorAll(".smBtn").forEach(btn => {
    btn.onclick = () => setBattleMode(btn.dataset.bmode);
  });

  document.getElementById("btnSpeed").onclick = () => {
    speedMul = speedMul === 1 ? 2 : 1;
    document.getElementById("btnSpeed").textContent = speedMul + "x";
  };

  document.getElementById("marchCanvas").addEventListener("click", (ev) => {
    if (!lastLayout) return;
    const rect = ev.currentTarget.getBoundingClientRect();
    const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
    const c = Math.floor((mx - lastLayout.ox) / lastLayout.cell);
    const r = Math.floor((my - lastLayout.oy) / lastLayout.cell);
    const st = D.stages[save.stageIdx];
    if (c < 0 || c >= st.cols || r < 0 || r >= st.rows) { selCell = null; UI.hidePopover(); return; }
    if (st.path.some(([pc, pr]) => pc === c && pr === r)) {
      selCell = null; UI.hidePopover();
      UI.toast("路面格保留給下班犬兵與敵軍，請點隆起的高台格！");
      return;
    }
    selCell = { c, r };
    openCellPopover(c, r, mx, my);
  });

  document.getElementById("btnQuickSummon").onclick = quickRandomSummon;
  document.getElementById("btnStageNext").onclick = () => {
    save.stageIdx = (save.stageIdx + 1) % D.stages.length;
    playerBoard.wave = 0; playerBoard.enemies = []; playerBoard.running = false;
    UI.hidePopover(); selCell = null;
    UI.toast("已切換關卡：" + D.stages[save.stageIdx].name);
    renderHudAndDocks();
  };
  document.getElementById("btnWaveStart").onclick = () => {
    const st = D.stages[save.stageIdx];
    if (playerBoard.running) return;
    playerBoard.wave++;
    playerBoard.spawnLeft = st.waves[(playerBoard.wave - 1) % st.waves.length];
    playerBoard.spawnTimer = 0.2; playerBoard.running = true;
    if (battleMode !== "solo") {
      partnerBoard.wave = playerBoard.wave;
      partnerBoard.spawnLeft = playerBoard.spawnLeft;
      partnerBoard.spawnTimer = 0.3; partnerBoard.running = true;
    }
    UI.hidePopover(); selCell = null;
    UI.toast(`⚔️ 第 ${playerBoard.wave} 波敵軍來襲！`);
    renderHudAndDocks();
  };
  document.getElementById("btnPvpSend").onclick = () => {
    if (playerBoard.gold < 60) { UI.toast("銅錢不足 💰60"); return; }
    playerBoard.gold -= 60;
    partnerBoard.enemies.push({ id: Math.random(), pathIdx: 0, hp: 280, maxHp: 280, ghostHp: 280, shield: 120, maxShield: 120, speed: 1.05, isBoss: false, isPvpSent: true, hitFlash: 0, hitShake: 0, stun: 0 });
    UI.toast("👹 已傳送 1 隻魔化干擾怪到對手棋盤！");
    renderHudAndDocks();
  };
  document.getElementById("btnEmotePing").onclick = () => {
    UI.toast(battleMode === "pvp" ? "📣 你對對手發送嘲諷：「放馬過來！」" : "📣 你對隊友喊話：「穩住，一起收頭！」");
  };

  // 犬村按鈕
  VIL.bindCanvasDrag(document.getElementById("villageCanvas"));
  document.getElementById("btnToggleBuild").onclick = () => {
    const dr = document.getElementById("buildDrawer");
    dr.classList.toggle("hidden");
    if (!dr.classList.contains("hidden")) renderBuildDrawer();
  };
  document.getElementById("btnClaimAll").onclick = () => {
    let total = 0;
    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      const amt = Math.floor(b.pending);
      if (amt > 0) { save.res[def.resKey] = (save.res[def.resKey] || 0) + amt; b.pending -= amt; total += amt; }
    }
    persist(); renderHudAndDocks();
    UI.toast(total ? `🧺 收成 ${total} 份封地資源！` : "資源還在累積中");
  };
  document.getElementById("btnSkipDay").onclick = () => { save.daySec += 95; };
  document.getElementById("btnKakashi").onclick = () => {
    save.res.wood += 12;
    const m = "🍥 白髮忍者通靈之術亂入！外派回禮 🪵+12 木材！";
    pushLog(m); document.getElementById("vfLogPill").textContent = m;
    persist(); renderHudAndDocks(); UI.toast(m);
  };
  document.getElementById("btnZoomVillage").onclick = () => {
    const z = VIL.cycleZoom();
    UI.toast(`🔍 犬村縮放 ${Math.round(z * 100)}%（單指可拖曳逛村）`);
  };
  document.getElementById("vfLogPill").onclick = () => {
    UI.openModal("📜 犬村即時動態", save.villageLogs.map(x => `<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08)">• ${x}</div>`).join(""));
  };

  // ==================== 主迴圈 ====================
  function loop(ts) {
    const rawDt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    const dt = rawDt * speedMul;
    timeSec += dt;

    const st = D.stages[save.stageIdx];
    stepBoard(playerBoard, st, dt, true);
    if (battleMode !== "solo") stepBoard(partnerBoard, st, dt, false);
    stepVillage(rawDt);

    if (screen === "march") {
      const selU = selCell ? playerBoard.units.find(u => !u.isSupport && u.c === selCell.c && u.r === selCell.r) : null;
      lastLayout = GFX.renderBoard(document.getElementById("marchCanvas"), playerBoard, st, timeSec, { selCell, selUnit: selU, isPartner: false });
      if (battleMode !== "solo") {
        GFX.renderBoard(document.getElementById("partnerCanvas"), partnerBoard, st, timeSec, { isPartner: true, isPvpEnemy: battleMode === "pvp" });
      }
      renderHudAndDocks();
    } else if (screen === "village") {
      const ph = VIL.render(document.getElementById("villageCanvas"), save, timeSec);
      document.getElementById("vfDayPill").textContent = ph.label;
      renderHudAndDocks();
    }
    requestAnimationFrame(loop);
  }

  UI.startTitleParticles();
  renderHudAndDocks();
  requestAnimationFrame(loop);
})();
