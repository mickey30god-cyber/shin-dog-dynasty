window.SHIN_BOARD_GFX = (function () {
  const imgCache = new Map();
  function getImg(src) {
    if (!src) return null;
    if (imgCache.has(src)) { const r = imgCache.get(src); return r.ok ? r.img : null; }
    const img = new Image();
    const rec = { img, ok: false };
    img.onload = () => { rec.ok = true; };
    img.onerror = () => { rec.ok = false; };
    img.src = src;
    imgCache.set(src, rec);
    return null;
  }

  function rrect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y); ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr); ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr); ctx.closePath();
  }

  // RO 仙境傳說立體爆擊底框（帶暗影與內層白金閃光）
  function drawRoCritBurst(ctx, x, y, radius, scale) {
    const spikes = 10, outerR = radius * scale, innerR = outerR * 0.56;
    ctx.save();
    ctx.translate(x, y);
    // 立體底影
    ctx.save();
    ctx.translate(2, 3);
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = (i % 2 === 0) ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(a) * r * 1.28, py = Math.sin(a) * r * 0.88;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fill();
    ctx.restore();

    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = (i % 2 === 0) ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(a) * r * 1.28, py = Math.sin(a) * r * 0.88;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(-2, -3, 2, 0, 0, outerR * 1.2);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.28, "#fff29e");
    g.addColorStop(0.65, "#ff991a");
    g.addColorStop(1, "#d92014");
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = "#4d0703"; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }

  // 優化 3D 立體漸層水藍護盾：上亮下漸層半透明，清晰透見底下怪物本體！
  function drawGradShield(ctx, x, y, rad, timeSec, ratio, hitPulse) {
    ctx.save();
    ctx.translate(x, y);
    const r = rad * (1.32 + (hitPulse > 0 ? 0.14 * hitPulse : 0));

    // 上亮下透垂直漸層半球氣罩
    const lg = ctx.createLinearGradient(0, -r, 0, r);
    lg.addColorStop(0.0, `rgba(195, 252, 255, ${0.58 + ratio * 0.18})`);
    lg.addColorStop(0.38, `rgba(74, 214, 255, ${0.28 + ratio * 0.14})`);
    lg.addColorStop(0.76, "rgba(42, 168, 232, 0.08)");
    lg.addColorStop(1.0, "rgba(25, 130, 210, 0.01)");
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();

    // 上半邊立體高光輪廓弧（下半部自然漸隱）
    const rim = ctx.createLinearGradient(0, -r, 0, r);
    rim.addColorStop(0.0, hitPulse > 0 ? "#ffffff" : "rgba(215, 255, 255, 0.92)");
    rim.addColorStop(0.55, "rgba(92, 224, 255, 0.45)");
    rim.addColorStop(1.0, "rgba(60, 180, 235, 0.05)");
    ctx.strokeStyle = rim;
    ctx.lineWidth = hitPulse > 0 ? 2.6 : 1.8;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();

    // 頂端立體鏡面反光月牙
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    const tilt = Math.sin(timeSec * 2.2) * 0.12;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.80, -Math.PI * 0.78 + tilt, -Math.PI * 0.28 + tilt);
    ctx.stroke();

    // 受擊擴散波紋
    if (hitPulse > 0) {
      ctx.strokeStyle = `rgba(220, 255, 255, ${hitPulse * 0.85})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r * (1.05 + (1 - hitPulse) * 0.35), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  function computeLayout(canvas, cols, rows, powerSaver) {
    const maxDpr = powerSaver ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(220, Math.floor(rect.width)), ch = Math.max(160, Math.floor(rect.height));
    if (canvas.width !== Math.floor(cw * maxDpr) || canvas.height !== Math.floor(ch * maxDpr)) {
      canvas.width = Math.floor(cw * maxDpr); canvas.height = Math.floor(ch * maxDpr);
    }
    const padX = 1, padTop = 2, padBot = 2;
    const cell = Math.max(18, Math.floor(Math.min((cw - padX * 2) / cols, (ch - padTop - padBot) / rows)));
    const bw = cell * cols, bh = cell * rows;
    const ox = Math.floor((cw - bw) / 2);
    const oy = Math.floor(padTop + (ch - padTop - padBot - bh) / 2);
    return { dpr: maxDpr, cw, ch, cell, bw, bh, ox, oy };
  }

  function drawHpBar3D(ctx, x, y, w, hp, maxHp, ghostHp, healFlash, shield, maxShield) {
    const h = 5.5;
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const gRatio = Math.max(0, Math.min(1, ghostHp / Math.max(1, maxHp)));
    ctx.fillStyle = "rgba(8, 7, 6, 0.9)";
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    if (gRatio > ratio) { ctx.fillStyle = "#ff9d3b"; ctx.fillRect(x, y, w * gRatio, h); }
    ctx.fillStyle = healFlash > 0 ? "#52ffab" : "#e8453c";
    ctx.fillRect(x, y, w * ratio, h);
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillRect(x, y, w * ratio, 1.3);
    if (shield > 0) {
      const sr = Math.max(0.08, Math.min(1, shield / Math.max(1, maxShield || shield)));
      ctx.fillStyle = "#7cf2ff";
      ctx.fillRect(x, y - 3, w * sr, 2.5);
    }
  }

  function pathPos(stage, pIdx, lay) {
    const clamped = Math.max(0, Math.min(stage.path.length - 1, pIdx));
    const i0 = Math.floor(clamped), i1 = Math.min(stage.path.length - 1, i0 + 1), f = clamped - i0;
    return {
      x: (stage.path[i0][0] * (1 - f) + stage.path[i1][0] * f + 0.5) * lay.cell + lay.ox,
      y: (stage.path[i0][1] * (1 - f) + stage.path[i1][1] * f + 0.5) * lay.cell + lay.oy
    };
  }

  function pathDirX(stage, pIdx, reverse) {
    const i0 = Math.max(0, Math.min(stage.path.length - 2, Math.floor(pIdx)));
    const dx = stage.path[i0 + 1][0] - stage.path[i0][0];
    return reverse ? -dx : dx;
  }

  function getSoldierImg(u, s) {
    if (u.isSupport) return getImg("assets/heroes/soldiers/soldier_logistics.png");
    if (s.kind === "長槍犬") return getImg("assets/heroes/soldiers/soldier_spear.png");
    if (s.kind === "弓箭犬") return getImg("assets/heroes/soldiers/soldier_archer.png");
    return getImg("assets/heroes/soldiers/soldier_shield.png");
  }

  function getEnemyImg(e, stage) {
    if (e.isBoss || e.kind === "boss") return getImg((stage && stage.bossImg) || "assets/enemies/enemy_boss_bull.png");
    if (e.flying || e.kind === "crow") return getImg("assets/enemies/enemy_crow_fly.png");
    if (e.kind === "turtle") return getImg("assets/enemies/enemy_turtle_shield.png");
    if (e.kind === "cat") return getImg("assets/enemies/enemy_cat_mres.png");
    if (e.kind === "boar" || e.kind === "elite") return getImg("assets/enemies/enemy_boar_armor.png");
    if (e.kind === "rat") return getImg("assets/enemies/enemy_rat.png");
    if ((e.maxShield || 0) > 0 && (e.shield > 0 || ((e.armor || 0) < 0.35 && (e.mdef || 0) < 0.35))) {
      return getImg("assets/enemies/enemy_turtle_shield.png");
    }
    if ((e.mdef || 0) >= 0.35) return getImg("assets/enemies/enemy_cat_mres.png");
    if ((e.armor || 0) >= 0.35) return getImg("assets/enemies/enemy_boar_armor.png");
    return getImg("assets/enemies/enemy_rat.png");
  }

  function renderBoard(canvas, board, stage, timeSec, opts) {
    if (!(opts && opts.isPartner) && window.SHIN_BATTLE_3D) {
      const lay3d = window.SHIN_BATTLE_3D.render(canvas, board, stage, timeSec, opts);
      if (lay3d) return lay3d;
    }
    const D = window.SHIN_DATA;
    const lay = computeLayout(canvas, stage.cols, stage.rows, opts && opts.powerSaver);
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(lay.dpr, lay.dpr);

    // 3A 震屏效果（開局省電模式自動關閉）
    if (board.shakeT > 0 && !(opts && opts.powerSaver)) {
      const mag = (board.shakeMag || 4) * Math.min(1, board.shakeT * 5);
      ctx.translate((Math.random() - 0.5) * 2 * mag, (Math.random() - 0.5) * 2 * mag);
    }

    // 1. 國風青黛霧氣地景延展（告別死黑邊框）
    const bgG = ctx.createRadialGradient(lay.cw * 0.5, lay.ch * 0.45, 30, lay.cw * 0.5, lay.ch * 0.5, Math.max(lay.cw, lay.ch) * 0.85);
    bgG.addColorStop(0, opts && opts.isPvpEnemy ? "#4d2c25" : "#3a5241");
    bgG.addColorStop(1, opts && opts.isPvpEnemy ? "#2e1a16" : "#25362c");
    ctx.fillStyle = bgG; ctx.fillRect(-12, -12, lay.cw + 24, lay.ch + 24);

    ctx.strokeStyle = "rgba(180, 230, 195, 0.045)"; ctx.lineWidth = 1;
    const startX = lay.ox % lay.cell, startY = lay.oy % lay.cell;
    for (let x = startX; x < lay.cw; x += lay.cell) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, lay.ch); ctx.stroke(); }
    for (let y = startY; y < lay.ch; y += lay.cell) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(lay.cw, y); ctx.stroke(); }

    const pathSet = new Set(stage.path.map(([c, r]) => `${c},${r}`));
    const depth = Math.max(4, Math.round(lay.cell * 0.13));

    const biomeCfg = (D.BIOMES && stage.biome && D.BIOMES[stage.biome]) || null;
    const tileHigh = getImg((biomeCfg && biomeCfg.high) || "assets/battle/tile_battle_highland.jpg");
    const tileRoad = getImg((biomeCfg && biomeCfg.road) || "assets/battle/tile_battle_road.jpg");
    const tileBridge = getImg("assets/battle/tile_battle_bridge.jpg");
    const propMud = getImg("assets/battle/prop_mud_slow.png");
    const propBush = getImg("assets/battle/prop_stealth_bush.png");
    const propDrum = getImg("assets/battle/prop_drum_buff.png");
    const spMud = new Set((stage.special && stage.special.mud) || []);
    const spBush = new Set((stage.special && stage.special.bush) || []);
    const drumArr = (board.drumTiles && board.drumTiles.length) ? board.drumTiles : ((stage.special && stage.special.drum) || []);
    const spDrum = new Set(drumArr);
    const drumCoords = drumArr.map(k => k.split(",").map(Number));
    const isBuffedByDrum = (cc, rr) => spDrum.has(`${cc},${rr}`) || drumCoords.some(([dc, dr]) => Math.abs(cc - dc) <= 1 && Math.abs(rr - dr) <= 1);
    const drumCharge = Math.min(100, Math.max(0, board.drumCharge || 0));
    const drumReady = drumCharge >= 100;
    const isTwinBridge = stage.id === "peach_2";

    // 2. 2.5D 水墨石磚立體格子（高台青石磚 ＋ 行軍土石路 ＋ 第二章雙橋木板）
    for (let r = 0; r < stage.rows; r++) {
      for (let c = 0; c < stage.cols; c++) {
        const x = lay.ox + c * lay.cell, y = lay.oy + r * lay.cell, s = lay.cell;
        const isPath = pathSet.has(`${c},${r}`);
        const isSel = opts && opts.selCell && opts.selCell.c === c && opts.selCell.r === r;
        if (isPath) {
          const useBridge = isTwinBridge && (r === 5 || r === 9) && c >= 2 && c <= 5;
          const rImg = useBridge ? (tileBridge || tileRoad) : tileRoad;
          if (rImg) {
            ctx.drawImage(rImg, x, y, s, s);
            ctx.fillStyle = (r + c) % 2 === 0 ? "rgba(12, 10, 8, 0.24)" : "rgba(12, 10, 8, 0.14)";
            ctx.fillRect(x, y, s, s);
          } else {
            ctx.fillStyle = (r + c) % 2 === 0 ? "#24211c" : "#2a2620";
            ctx.fillRect(x, y, s, s);
          }
          if (!pathSet.has(`${c},${r - 1}`)) {
            const sh = ctx.createLinearGradient(x, y, x, y + depth + 4);
            sh.addColorStop(0, "rgba(0,0,0,0.68)"); sh.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = sh; ctx.fillRect(x, y, s, depth + 4);
          }
          if (spMud.has(`${c},${r}`) && propMud) ctx.drawImage(propMud, x + 2, y + 4, s - 4, s - 6);
          if (spBush.has(`${c},${r}`) && propBush) ctx.drawImage(propBush, x - 2, y - 8, s + 4, s + 8);
          ctx.strokeStyle = "rgba(255, 232, 185, 0.08)";
          ctx.strokeRect(x + 1.5, y + 1.5, s - 3, s - 3);
        } else {
          const pad = 1.5, bx = x + pad, by = y + pad, bw = s - pad * 2, bh = s - pad * 2;
          rrect(ctx, bx, by + 2, bw, bh, 5);
          ctx.fillStyle = "#101b14"; ctx.fill();
          const topY = by - Math.round(depth * 0.42);
          const topH = bh - Math.round(depth * 0.28);
          rrect(ctx, bx, topY, bw, topH, 5);
          if (tileHigh) {
            ctx.save();
            ctx.clip();
            ctx.drawImage(tileHigh, bx, topY, bw, topH);
            ctx.fillStyle = isSel
              ? "rgba(255, 224, 110, 0.28)"
              : ((r + c) % 2 === 0 ? "rgba(16, 30, 22, 0.22)" : "rgba(22, 38, 28, 0.10)");
            ctx.fillRect(bx, topY, bw, topH);
            ctx.restore();
          } else {
            const tg = ctx.createLinearGradient(bx, topY, bx, topY + bh);
            if (isSel) { tg.addColorStop(0, "#68854f"); tg.addColorStop(1, "#39522e"); }
            else if ((r + c) % 2 === 0) { tg.addColorStop(0, "#3a5744"); tg.addColorStop(1, "#253b2d"); }
            else { tg.addColorStop(0, "#42614d"); tg.addColorStop(1, "#2c4435"); }
            ctx.fillStyle = tg; ctx.fill();
          }
          ctx.strokeStyle = isSel ? "#ffe57f" : "rgba(186, 240, 202, 0.26)";
          ctx.lineWidth = isSel ? 2 : 1; ctx.stroke();

          if (spDrum.has(`${c},${r}`)) {
            // v0.7.0 王牌戰鼓祭壇（可直接站主將！蓄滿100%亮金環可主動敲鼓震陣！）
            const dcx = bx + bw * 0.5, dcy = topY + topH * 0.5;
            const hasHeroOnDrum = board.units.some(u => u.c === c && u.r === r);
            const dPulse = drumReady ? (0.72 + Math.sin(timeSec * 8 + c) * 0.28) : (0.50 + Math.sin(timeSec * 4 + c) * 0.18);
            const dg = ctx.createRadialGradient(dcx, dcy, 2, dcx, dcy, bw * 0.62);
            dg.addColorStop(0, drumReady ? "rgba(255, 224, 96, 0.52)" : "rgba(240, 185, 72, 0.28)");
            dg.addColorStop(1, "rgba(240, 185, 72, 0)");
            ctx.fillStyle = dg;
            ctx.fillRect(bx, topY, bw, topH);

            ctx.strokeStyle = drumReady ? `rgba(255, 232, 118, ${dPulse})` : `rgba(255, 206, 92, ${dPulse})`;
            ctx.lineWidth = drumReady ? 2.8 : 2.0;
            rrect(ctx, bx + 1, topY + 1, bw - 2, topH - 2, 5); ctx.stroke();

            // 戰鼓立繪（若已站主將，縮小做底座光陣免遮擋英雄臉）
            if (propDrum) {
              ctx.save();
              ctx.globalAlpha = hasHeroOnDrum ? 0.52 : 0.96;
              if (hasHeroOnDrum) {
                ctx.drawImage(propDrum, bx + bw * 0.12, topY + topH * 0.14, bw * 0.76, topH * 0.76);
              } else {
                ctx.drawImage(propDrum, bx - s * 0.06, topY - s * 0.14, bw + s * 0.12, topH + s * 0.18);
              }
              ctx.restore();
            }

            // 鼓韻蓄能金環（未滿顯示進度弧，蓄滿雙環呼吸發光）
            ctx.save();
            ctx.strokeStyle = drumReady ? "#fff08a" : "rgba(255, 212, 92, 0.78)";
            ctx.lineWidth = drumReady ? 2.4 : 2.0;
            ctx.beginPath();
            ctx.arc(dcx, dcy, bw * 0.41, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * (drumCharge / 100));
            ctx.stroke();
            ctx.restore();

            if (!hasHeroOnDrum) {
              ctx.fillStyle = drumReady ? "rgba(130, 32, 12, 0.92)" : "rgba(38, 24, 6, 0.88)";
              rrect(ctx, bx + bw * 0.06, topY + topH - 12.5, bw * 0.88, 11.5, 4); ctx.fill();
              ctx.fillStyle = drumReady ? "#fff08a" : "#ffe580"; ctx.font = "900 8.2px sans-serif"; ctx.textAlign = "center";
              ctx.fillText(drumReady ? "🥁點我敲鼓!" : "🥁可站主將", bx + bw * 0.5, topY + topH - 3.8);
            }
          } else {
            // 若位於戰鼓周圍 8 格內，高台邊緣亮出淡金攻速光暈提示！
            if (isBuffedByDrum(c, r)) {
              const bGlow = 0.22 + Math.sin(timeSec * 3.8 + c + r) * 0.08;
              ctx.strokeStyle = `rgba(255, 214, 92, ${bGlow + 0.24})`; ctx.lineWidth = 1.6;
              rrect(ctx, bx + 1.5, topY + 1.5, bw - 3, topH - 3, 4); ctx.stroke();
            }
            if (!opts.isPartner && !board.units.some(u => u.c === c && u.r === r)) {
              ctx.fillStyle = isSel ? "rgba(255,229,127,0.82)" : (isBuffedByDrum(c, r) ? "rgba(255,224,110,0.45)" : "rgba(220,248,228,0.20)");
              ctx.beginPath(); ctx.arc(bx + bw / 2, topY + topH / 2, Math.max(2.5, s * 0.075), 0, Math.PI * 2); ctx.fill();
            }
          }
        }
      }
    }

    // 3. 路面香油緩速帶（孫權押鏢犬灑出）＆流動行軍虛線
    for (const op of (board.oilPuddles || [])) {
      const pos = pathPos(stage, op.pathIdx, lay);
      ctx.save();
      ctx.globalAlpha = Math.min(0.65, op.life * 0.25);
      const og = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, lay.cell * 0.42);
      og.addColorStop(0, "#d99226"); og.addColorStop(1, "rgba(92, 48, 12, 0)");
      ctx.fillStyle = og;
      ctx.beginPath(); ctx.ellipse(pos.x, pos.y, lay.cell * 0.42, lay.cell * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = "rgba(234, 185, 85, 0.24)";
    ctx.lineWidth = Math.max(2, lay.cell * 0.055);
    ctx.setLineDash([6, 8]); ctx.lineDashOffset = -timeSec * 22;
    ctx.beginPath();
    stage.path.forEach(([c, r], idx) => {
      const px = lay.ox + (c + 0.5) * lay.cell, py = lay.oy + (r + 0.5) * lay.cell;
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke(); ctx.restore();

    // 4. 敵門（妖氣石拱門） & 犬村大門（保衛家園終點）水墨立體門樓
    const p0 = pathPos(stage, 0, lay), pE = pathPos(stage, stage.path.length - 1, lay);
    const eGateImg = getImg("assets/battle/prop_enemy_gate.png");
    const aGateImg = getImg("assets/battle/prop_ally_gate.png");
    const gateSz = lay.cell * 1.18;
    if (eGateImg) {
      ctx.drawImage(eGateImg, p0.x - gateSz * 0.5, p0.y - gateSz * 0.58, gateSz, gateSz);
    } else {
      ctx.fillStyle = "rgba(205, 52, 42, 0.34)";
      ctx.beginPath(); ctx.arc(p0.x, p0.y, lay.cell * 0.42, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "rgba(38, 12, 12, 0.85)";
    rrect(ctx, p0.x - 16, p0.y + lay.cell * 0.24, 32, 12, 5); ctx.fill();
    ctx.fillStyle = "#ffcfb3"; ctx.font = "900 9px sans-serif";
    ctx.textAlign = "center"; ctx.fillText("敵門", p0.x, p0.y + lay.cell * 0.24 + 9);

    const pulse = 0.86 + Math.sin(timeSec * 3.5) * 0.14;
    ctx.strokeStyle = `rgba(98, 245, 174, ${0.48 * pulse})`; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(pE.x, pE.y + lay.cell * 0.18, lay.cell * 0.46 * pulse, lay.cell * 0.22 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    if (aGateImg) {
      ctx.drawImage(aGateImg, pE.x - gateSz * 0.5, pE.y - gateSz * 0.62, gateSz, gateSz);
    }
    ctx.fillStyle = "rgba(12, 34, 24, 0.88)";
    rrect(ctx, pE.x - 16, pE.y + lay.cell * 0.24, 32, 12, 5); ctx.fill();
    ctx.fillStyle = "#b8ffdc"; ctx.font = "900 9.5px sans-serif";
    ctx.textAlign = "center"; ctx.fillText("🏡犬村", pE.x, pE.y + lay.cell * 0.24 + 9);

    // 5. 選取武將高亮攻擊範圍格（遠距物理同步標出「遠程狙擊紅金格」與「近身衰減格」！）
    if (opts && opts.selUnit) {
      const su = opts.selUnit, sh = D.heroes.find(x => x.id === su.heroId);
      if (sh && !sh.isSupport) {
        for (let r = 0; r < stage.rows; r++) {
          for (let c = 0; c < stage.cols; c++) {
            const dist = Math.hypot(c - su.c, r - su.r);
            if (dist <= sh.range + 0.25) {
              if (sh.isRangedPhys) {
                ctx.fillStyle = dist >= sh.range * 0.68 ? "rgba(255, 170, 64, 0.26)" : (dist <= 1.35 ? "rgba(150, 165, 180, 0.14)" : "rgba(255, 224, 102, 0.18)");
              } else {
                ctx.fillStyle = "rgba(255, 224, 102, 0.18)";
              }
              ctx.fillRect(lay.ox + c * lay.cell + 2, lay.oy + r * lay.cell + 2, lay.cell - 4, lay.cell - 4);
            }
          }
        }
      } else if (sh && sh.isSupport) {
        // 輔助主公亮起全圖溫柔金光框
        ctx.strokeStyle = "rgba(255, 224, 110, 0.45)"; ctx.lineWidth = 2.5;
        ctx.strokeRect(lay.ox + 2, lay.oy + 2, lay.bw - 4, lay.bh - 4);
      }
    }

    // 5.2 移位／互換目標高亮環
    if (board.repositionUid) {
      const mv = (board.units || []).find(u => u.uid === board.repositionUid);
      if (mv) {
        const pulse = 0.55 + 0.45 * Math.sin(timeSec * 8);
        ctx.save();
        ctx.strokeStyle = `rgba(116, 232, 255, ${pulse})`;
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(lay.ox + mv.c * lay.cell + 2, lay.oy + mv.r * lay.cell + 2, lay.cell - 4, lay.cell - 4);
        ctx.restore();
      }
    }

    // 5.5 v0.7.0 減法聚焦：已移除相鄰異屬合成光橋，改以戰鼓祭壇與元素固有特效作為戰場焦點！

    // 6. 路面犬兵與全程後勤犬（真水墨立繪＋依方向翻轉＋跑步彈跳揚塵＋動作光環！）
    for (const u of board.units) {
      const s = u.soldier;
      if (!s || !s.active) continue;
      const pos = pathPos(stage, s.pathIdx, lay);
      const runBob = Math.abs(Math.sin(timeSec * 15 + u.uid)) * 4.2;
      const rad = lay.cell * 0.27;
      const actSwing = s.actAnim > 0 ? Math.sin(s.actAnim * Math.PI * 4) : 0;
      const dirX = pathDirX(stage, s.pathIdx, !s.returning);
      const faceLeft = dirX < 0;

      ctx.save();
      if (!opts.powerSaver && Math.sin(timeSec * 15 + u.uid) > 0.62) {
        ctx.fillStyle = "rgba(235, 220, 195, 0.36)";
        ctx.beginPath(); ctx.arc(pos.x + (faceLeft ? 6 : -6), pos.y + rad * 0.72, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "rgba(0,0,0,0.48)";
      ctx.beginPath(); ctx.ellipse(pos.x, pos.y + rad * 0.82, rad * 0.96, rad * 0.38, 0, 0, Math.PI * 2); ctx.fill();

      const sImg = getSoldierImg(u, s);
      ctx.translate(pos.x, pos.y - runBob);
      if (s.actAnim > 0) {
        ctx.strokeStyle = u.isSupport ? "rgba(255, 224, 102, 0.82)" : "rgba(130, 235, 255, 0.88)";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, rad * (1.25 + (1 - s.actAnim) * 0.85), 0, Math.PI * 2); ctx.stroke();
      }
      if (sImg) {
        ctx.save();
        if (s.returning) ctx.globalAlpha = 0.72;
        ctx.rotate(actSwing * 0.16);
        ctx.scale(faceLeft ? -1 : 1, 1);
        const sz = lay.cell * 0.82;
        ctx.drawImage(sImg, -sz * 0.5, -sz * 0.68, sz, sz);
        ctx.restore();
        if (s.returning) {
          ctx.font = "10px sans-serif"; ctx.textAlign = "center";
          ctx.fillText("💼", 0, -rad * 1.15);
        }
      } else {
        ctx.rotate(actSwing * 0.22);
        const sg = ctx.createRadialGradient(-rad * 0.3, -rad * 0.3, 1, 0, 0, rad);
        if (u.isSupport) { sg.addColorStop(0, "#ffe47a"); sg.addColorStop(1, "#b87a14"); }
        else if (s.returning) { sg.addColorStop(0, "#a8b4c2"); sg.addColorStop(1, "#55606e"); }
        else { sg.addColorStop(0, "#5cc0ff"); sg.addColorStop(1, "#1e5b8f"); }
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#fff4d2"; ctx.lineWidth = 1.5; ctx.stroke();
      }
      ctx.restore();
    }

    // 6.5 🛵 鄙視柴犬外送員沿道路飆車送動態剋屬便當！
    for (const del of (board.deliveries || [])) {
      const pos = pathPos(stage, del.pathIdx, lay);
      const bob = Math.sin(timeSec * 24) * 2;
      const r = lay.cell * 0.34;
      ctx.save();
      // 排氣管白煙
      for (let k = 1; k <= 2; k++) {
        ctx.fillStyle = `rgba(240, 240, 245, ${0.42 - k * 0.14})`;
        ctx.beginPath(); ctx.arc(pos.x + k * 7, pos.y + 6 + bob, 4 + k * 1.5, 0, Math.PI * 2); ctx.fill();
      }
      const dImg = getImg("assets/props/event_delivery_smug.png");
      if (dImg) {
        ctx.drawImage(dImg, pos.x - r, pos.y - r - 4 + bob, r * 2, r * 2);
      } else {
        ctx.fillStyle = "#f2b830";
        ctx.beginPath(); ctx.arc(pos.x, pos.y + bob, r * 0.85, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.font = `${Math.max(13, Math.round(lay.cell * 0.34))}px sans-serif`; ctx.textAlign = "center";
        ctx.fillText("🛵", pos.x, pos.y + 5 + bob);
      }
      ctx.fillStyle = "rgba(16, 14, 10, 0.92)";
      rrect(ctx, pos.x - 28, pos.y - r - 15, 56, 13, 6); ctx.fill();
      ctx.fillStyle = "#ffe07a"; ctx.font = "900 9px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(del.label || "🍱外送!", pos.x, pos.y - r - 5.5);
      ctx.restore();
    }

    // 7. 敵軍妖獸與大王（6類水墨真立繪＋行進翻轉＋飛翼懸浮＋物魔防光環＋漸層半透明3D藍盾！）
    for (const e of board.enemies) {
      const pos = pathPos(stage, e.pathIdx, lay);
      const bob = e.flying
        ? (6 + Math.sin(timeSec * 10 + e.id * 9) * 4.5)
        : Math.abs(Math.sin(timeSec * 8 + e.id * 9)) * 3.2;
      const rad = lay.cell * (e.isBoss ? 0.42 : (e.isElite ? 0.32 : 0.27));
      const sx = e.hitShake > 0 ? (Math.random() - 0.5) * 5 : 0;
      const elDef = D.ELEMENTS[e.elem] || D.ELEMENTS.earth;
      const dirX = pathDirX(stage, e.pathIdx, false);
      const faceLeft = dirX < 0;

      // 投影（飛行妖鴉投影較小且距本體更遠）
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + rad * 0.8, rad * (e.flying ? 0.68 : 0.96), rad * (e.flying ? 0.26 : 0.38), 0, 0, Math.PI * 2);
      ctx.fill();

      // 腳下屬性／雙防微光圈（高魔防淡紫、高物防古金、PK怪亮紫、魔王暗紅）
      ctx.strokeStyle = e.isBoss ? "rgba(255, 72, 92, 0.78)"
        : (e.isPvpSent ? "rgba(212, 107, 255, 0.85)"
        : (e.mdef >= 0.35 ? "rgba(195, 135, 255, 0.65)"
        : (e.armor >= 0.35 ? "rgba(255, 204, 108, 0.65)" : elDef.color)));
      ctx.lineWidth = e.isBoss ? 2.4 : 1.5;
      ctx.beginPath(); ctx.ellipse(pos.x, pos.y + rad * 0.65, rad * 0.92, rad * 0.38, 0, 0, Math.PI * 2); ctx.stroke();

      const eImg = getEnemyImg(e, stage);
      if (eImg) {
        const sz = lay.cell * (e.isBoss ? 1.38 : (e.isElite ? 1.05 : 0.88));
        ctx.save();
        if (e.stealthed) ctx.globalAlpha = 0.44;
        ctx.translate(pos.x + sx, pos.y - bob);
        ctx.scale(faceLeft ? -1 : 1, 1);
        ctx.drawImage(eImg, -sz * 0.5, -sz * 0.66, sz, sz);
        ctx.restore();
        if (e.stealthed) {
          ctx.save();
          ctx.strokeStyle = "rgba(120, 255, 170, 0.78)"; ctx.lineWidth = 1.8; ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.arc(pos.x + sx, pos.y - bob - rad * 0.1, rad * 1.15, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "rgba(14, 42, 22, 0.92)";
          rrect(ctx, pos.x - 20, pos.y - bob - rad * 1.25, 40, 14, 6); ctx.fill();
          ctx.strokeStyle = "#6ef2b4"; ctx.lineWidth = 1; ctx.stroke();
          ctx.fillStyle = "#9effb5"; ctx.font = "900 9.5px sans-serif"; ctx.textAlign = "center";
          ctx.fillText("🌿潛行", pos.x, pos.y - bob - rad * 1.25 + 10.5);
          ctx.restore();
        }
        if (e.hitFlash > 0) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
          ctx.beginPath(); ctx.arc(pos.x + sx, pos.y - bob - rad * 0.2, rad * 0.85, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        const eg = ctx.createRadialGradient(pos.x - rad * 0.3, pos.y - bob - rad * 0.3, 2, pos.x, pos.y - bob, rad);
        if (e.isBoss) { eg.addColorStop(0, "#ff6859"); eg.addColorStop(1, "#6b1111"); }
        else { eg.addColorStop(0, elDef.color); eg.addColorStop(1, "#2a201a"); }
        ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(pos.x + sx, pos.y - bob, rad, 0, Math.PI * 2); ctx.fill();
      }

      // 漸層半透明立體水藍護盾
      if (e.shield > 0) {
        drawGradShield(ctx, pos.x + sx, pos.y - bob - rad * 0.12, rad * 1.08, timeSec, e.shield / Math.max(1, e.maxShield), e.shieldHit || 0);
      }

      // v0.7.0 魔王蓄力預警紅圈（施放絕技前 1.2 秒紅圈收縮預警，讓玩家能開計策／敲戰鼓應對！）
      if (e.telegraphT > 0) {
        const tp = Math.max(0, Math.min(1, e.telegraphT / 1.2));
        const tr = rad * (1.25 + tp * 1.35);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 58, 72, ${0.95 - tp * 0.3})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.arc(pos.x + sx, pos.y - bob, tr, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "rgba(180, 18, 28, 0.90)";
        rrect(ctx, pos.x - 26, pos.y - bob - rad * 2.05, 52, 13, 5); ctx.fill();
        ctx.fillStyle = "#fff2a6"; ctx.font = "900 8.8px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(`⚠️蓄力 ${e.telegraphT.toFixed(1)}s`, pos.x, pos.y - bob - rad * 2.05 + 10);
        ctx.restore();
      }

      // 右上角迷你元素徽章（清晰辨認本隻怪屬性，不擋怪物臉！）
      ctx.fillStyle = "rgba(12, 10, 8, 0.82)";
      ctx.beginPath(); ctx.arc(pos.x + rad * 0.85, pos.y - bob - rad * 0.78, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.font = "9.5px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(elDef.ico, pos.x + rad * 0.85, pos.y - bob - rad * 0.78 + 3.5);

      // v0.7.0 元素固有異常狀態微型角標（🔥灼燒 / ❄️寒霜層數 / 🪨震甲破防）
      const stIcons = [];
      if ((e.burnT || 0) > 0) stIcons.push(`🔥${e.burnStacks > 1 ? e.burnStacks : ""}`);
      if ((e.frostStacks || 0) > 0 && (e.frostT || 0) > 0) stIcons.push(`❄️${e.frostStacks}`);
      if ((e.rockShredT || 0) > 0) stIcons.push("🪨");
      if (stIcons.length) {
        ctx.font = "8.5px sans-serif"; ctx.textAlign = "left";
        ctx.fillText(stIcons.join(""), pos.x - rad * 1.15, pos.y - bob - rad * 0.78 + 3);
      }

      drawHpBar3D(ctx, pos.x - rad * 1.15, pos.y - rad * 1.42 - bob * 0.3, rad * 2.3, e.hp, e.maxHp, e.ghostHp, 0, e.shield, e.maxShield);
    }

    // 7.5 伏擊草叢前景葉層（半透明壓在怪物下半身上，呈現真正鑽進草叢潛行感！）
    if (propBush && spBush.size) {
      ctx.save();
      ctx.globalAlpha = 0.56;
      for (const bk of spBush) {
        const [bc, brRow] = bk.split(",").map(Number);
        const bx = lay.ox + bc * lay.cell, by = lay.oy + brRow * lay.cell, s = lay.cell;
        ctx.drawImage(propBush, bx - 2, by - 4, s + 4, s + 4);
      }
      ctx.restore();
    }

    // 8. 高台全體犬武將（含劉備／曹操／孫權／華佗輔助光環可視化＋便當激勵標示！）
    const bondedSet = board.bondedUids || new Set();
    const activeSupUnits = board.units.filter(x => x.isSupport);
    const globalSupPct = (board.supAuraPct != null)
      ? Math.round(board.supAuraPct * 100)
      : activeSupUnits.reduce((acc, s) => acc + 12 + ((s.lv || 1) - 1) * 4, 0);
    for (const u of board.units) {
      const h = D.heroes.find(x => x.id === u.heroId);
      if (!h) continue;
      const elDef = D.ELEMENTS[h.elem] || D.ELEMENTS.wind;
      const ux = lay.ox + (u.c + 0.5) * lay.cell;
      const uy = lay.oy + (u.r + 0.5) * lay.cell - Math.round(depth * 0.32);
      const rad = lay.cell * 0.36;

      // 完整動態角色動畫：落地彈跳 ＋ 待機呼吸起伏 ＋ 攻擊方向性前衝／拉弓後座力！
      const breath = Math.sin(timeSec * 3.4 + u.c * 1.3 + u.r * 0.9);
      const scaleY = 1 + breath * 0.032;
      const scaleX = 1 - breath * 0.022;
      const dropY = (u.spawnAnim || 0) > 0 ? -Math.sin(u.spawnAnim * Math.PI) * lay.cell * 0.45 : 0;
      const lungeMag = u.atkAnim > 0 ? Math.sin(u.atkAnim * Math.PI) : 0;
      const dirSign = h.isRangedPhys ? -1 : 1;
      const atkDx = lungeMag * (u.atkDirX || 0) * lay.cell * 0.16 * dirSign;
      const atkDy = lungeMag * (u.atkDirY || 0) * lay.cell * 0.16 * dirSign - lungeMag * 3.5;
      const atkTilt = lungeMag * (u.atkDirX || 0.4) * (h.dmgType === "magic" ? 0.14 : 0.20) * dirSign;

      if (bondedSet.has(u.uid) || u.isSupport) {
        const bp = 1 + Math.sin(timeSec * 5 + u.c) * 0.06;
        ctx.strokeStyle = u.isSupport ? "rgba(255, 224, 110, 0.72)" : "rgba(255, 190, 75, 0.65)";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(ux, uy + rad * 0.62, rad * 1.08 * bp, rad * 0.48 * bp, 0, 0, Math.PI * 2); ctx.stroke();
      }
      if (u.demon) {
        const dp = 1 + Math.sin(timeSec * 9) * 0.08;
        const dg = ctx.createRadialGradient(ux, uy, rad * 0.3, ux, uy, rad * 1.42 * dp);
        dg.addColorStop(0, "rgba(255, 42, 92, 0.48)"); dg.addColorStop(1, "rgba(255, 42, 92, 0)");
        ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(ux, uy, rad * 1.42 * dp, 0, Math.PI * 2); ctx.fill();
        if (!opts.powerSaver) {
          for (let em = 0; em < 3; em++) {
            const ep = (timeSec * 1.8 + em * 0.33 + u.c) % 1;
            const exP = ux + Math.sin(timeSec * 6 + em * 2.1) * rad * 0.85;
            const eyP = uy + rad * 0.45 - ep * rad * 1.9;
            ctx.fillStyle = `rgba(255, 92, 128, ${1 - ep})`;
            ctx.beginPath(); ctx.arc(exP, eyP, 2.2 * (1 - ep * 0.5), 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      const hasSupAura = !u.isSupport && !u.demon && globalSupPct > 0;
      if (hasSupAura) {
        const spP = 1 + Math.sin(timeSec * 4 + u.c + u.r) * 0.05;
        ctx.strokeStyle = "rgba(255, 224, 118, 0.52)"; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(ux, uy + rad * 0.68, rad * 1.16 * spP, rad * 0.50 * spP, 0, 0, Math.PI * 2); ctx.stroke();
      }
      if (u.buffTimer > 0 || isBuffedByDrum(u.c, u.r)) {
        const bCol = u.buffTimer > 0 ? "rgba(104, 255, 180, 0.92)" : "rgba(255, 220, 96, 0.85)";
        ctx.strokeStyle = bCol; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(ux, uy, rad * 1.12, 0, Math.PI * 2); ctx.stroke();
      }

      ctx.fillStyle = "rgba(0,0,0,0.52)";
      ctx.beginPath(); ctx.ellipse(ux + atkDx * 0.3, uy + rad * 0.78, rad * 0.88, rad * 0.36, 0, 0, Math.PI * 2); ctx.fill();

      const img = getImg(u.demon ? h.imgDemon : h.imgBattle) || getImg(h.imgBattle);
      ctx.save();
      ctx.translate(ux + atkDx, uy + atkDy + dropY);
      ctx.rotate(atkTilt);
      ctx.scale((u.facingLeft ? -1 : 1) * scaleX, scaleY);
      if (img) {
        ctx.drawImage(img, -rad * 1.52, -rad * 1.82, rad * 3.04, rad * 3.04);
      } else {
        const cg = ctx.createRadialGradient(-rad * 0.3, -rad * 0.3, 2, 0, 0, rad);
        cg.addColorStop(0, u.demon ? "#ff4c6d" : h.color); cg.addColorStop(1, u.demon ? "#3b0a18" : "#15201b");
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = u.isSupport ? "#ffe078" : (u.demon ? "#ff829b" : elDef.color); ctx.lineWidth = 2; ctx.stroke();
        ctx.scale(u.facingLeft ? -1 : 1, 1);
        ctx.fillStyle = "#fff9eb"; ctx.font = `900 ${Math.max(9, Math.round(lay.cell * 0.23))}px sans-serif`; ctx.textAlign = "center";
        ctx.fillText(h.name, 0, 3.5);
      }
      ctx.restore();

      // 右上角：五行元素徽章
      ctx.fillStyle = "rgba(12,10,8,0.88)";
      ctx.beginPath(); ctx.arc(ux + rad * 0.92, uy - rad * 0.78, Math.max(9, lay.cell * 0.16), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = elDef.color; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.font = `${Math.max(12, Math.round(lay.cell * 0.24))}px sans-serif`; ctx.textAlign = "center";
      ctx.fillText(u.isSupport ? "👑" : elDef.ico, ux + rad * 0.92, uy - rad * 0.78 + 4.5);

      // v0.8.0 左上角：清晰戰場職業標記（一眼辨識 💎盾 / 🪓甲 / 🦅空 / 🌀群 / ⛓️控 / 🔮法 / 👑輔！）
      const rb = D.ROLE_BADGES && D.ROLE_BADGES[h.role];
      if (rb) {
        const pw = Math.max(17, Math.round(lay.cell * 0.30));
        const ph = 13;
        const px = ux - rad * 1.18;
        const py = uy - rad * 1.16;
        ctx.save();
        ctx.fillStyle = "rgba(12, 9, 7, 0.88)";
        rrect(ctx, px - 1, py - 1, pw + 2, ph + 2, 5); ctx.fill();
        ctx.fillStyle = rb.bg;
        rrect(ctx, px, py, pw, ph, 4); ctx.fill();
        ctx.strokeStyle = rb.border; ctx.lineWidth = 1.15; ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = `900 ${Math.max(8.5, Math.round(lay.cell * 0.165))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(rb.short, px + pw / 2, py + ph - 2.8);
        ctx.restore();
      }

      // 狀態泡泡移到「等級牌正上方、緊靠左側邊緣」，乾淨留在自己格內絕不遮臉也不撞鄰居！
      if (!u.isSupport && !u.demon && (u.buffTimer > 0 || globalSupPct > 0)) {
        const hasBento = u.buffTimer > 0;
        const txtL = hasBento ? (globalSupPct > 0 ? `🍱👑+${globalSupPct}%` : "🍱+速") : `👑+${globalSupPct}%`;
        const bwS = Math.min(rad * 1.95, hasBento && globalSupPct > 0 ? 48 : 36);
        const bxS = ux - rad;
        const byS = uy + rad * 0.40 - 13;
        ctx.fillStyle = hasBento ? "rgba(14, 72, 46, 0.94)" : "rgba(68, 48, 10, 0.92)";
        rrect(ctx, bxS, byS, bwS, 11.5, 5); ctx.fill();
        ctx.strokeStyle = hasBento ? "#6effb8" : "#ffe078"; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = hasBento ? "#a8ffd6" : "#fff2bd";
        ctx.font = "900 8px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(txtL, bxS + bwS / 2, byS + 8.5);
      }

      // 底部三國鎏金胡桃等級牌 ＋ 魔氣條（Lv.5 滿級顯示亮金 👑MAX！）
      const isMaxB = (u.lv || 1) >= (D.MAX_BATTLE_LV || 5);
      ctx.fillStyle = isMaxB ? "rgba(74, 48, 10, 0.96)" : "rgba(38, 27, 18, 0.94)";
      rrect(ctx, ux - rad, uy + rad * 0.40, rad * 2, 12.5, 5); ctx.fill();
      ctx.strokeStyle = isMaxB ? "#ffe675" : "rgba(216, 172, 92, 0.72)"; ctx.lineWidth = isMaxB ? 1.5 : 1.1; ctx.stroke();
      ctx.fillStyle = u.demon ? "#ff9fb2" : (isMaxB ? "#fff3a1" : ((u.rage || 0) >= 100 ? "#ffdf70" : "#ffe699"));
      ctx.font = "900 8.8px sans-serif"; ctx.textAlign = "center";
      const lvLabel = isMaxB ? "👑MAX" : ("Lv." + (u.lv || 1));
      ctx.fillText((u.demon ? "🩸" : ((u.rage || 0) >= 100 ? "⚡" : "")) + lvLabel, ux, uy + rad * 0.40 + 9.2);
      if (!u.isSupport) {
        const rPct = u.demon ? Math.max(0, (u.demonTimer || 0) / 14) : Math.min(1, (u.rage || 0) / 100);
        ctx.fillStyle = "rgba(0,0,0,0.75)";
        ctx.fillRect(ux - rad * 0.85, uy + rad * 0.40 + 13, rad * 1.7, 3);
        ctx.fillStyle = u.demon ? "#ff3b6b" : (rPct >= 1 ? "#ffe066" : "#b56bff");
        ctx.fillRect(ux - rad * 0.85, uy + rad * 0.40 + 13, rad * 1.7 * rPct, 3);
      }
    }

    // 9. 立體 3D 攻擊特效（貼地透視衝擊環＋暗影雙層刀弧＋分岔電鏈＋投射拋物線＋破盾折射藍晶）
    for (const v of board.vfx) {
      const p = 1 - Math.max(0, v.life / v.maxLife);
      const alpha = Math.max(0, 1 - p);
      const x1 = lay.ox + (v.c1 + 0.5) * lay.cell, y1 = lay.oy + (v.r1 + 0.5) * lay.cell;
      const x2 = lay.ox + (v.c2 + 0.5) * lay.cell, y2 = lay.oy + (v.r2 + 0.5) * lay.cell;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (v.kind === "melee_slash" || v.kind === "slash") {
        // 純近戰大刀／斧弧斬：厚重玄墨冷鋼弧刃＋細微屬性鋒芒（絕非魔法光球！）
        const ang = Math.atan2(y2 - y1, x2 - x1);
        ctx.translate(x2, y2); ctx.rotate(ang);
        ctx.lineCap = "round";
        ctx.strokeStyle = "rgba(10, 10, 12, 0.72)"; ctx.lineWidth = 10 * alpha + 2;
        ctx.beginPath(); ctx.arc(-lay.cell * 0.18, 3, lay.cell * (0.42 + p * 0.22), -1.15, 1.15); ctx.stroke();
        ctx.strokeStyle = "#d9e4ee"; ctx.lineWidth = 6.5 * alpha + 1.5;
        ctx.beginPath(); ctx.arc(-lay.cell * 0.18, 0, lay.cell * (0.42 + p * 0.22), -1.05, 1.05); ctx.stroke();
        ctx.strokeStyle = v.color; ctx.lineWidth = 3.0 * alpha;
        ctx.beginPath(); ctx.arc(-lay.cell * 0.12, 0, lay.cell * (0.46 + p * 0.24), -0.9, 0.9); ctx.stroke();
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.8 * alpha;
        ctx.beginPath(); ctx.arc(-lay.cell * 0.16, 0, lay.cell * (0.40 + p * 0.20), -0.75, 0.75); ctx.stroke();
      } else if (v.kind === "melee_thrust") {
        // 純近戰長槍／方天畫戟多段鋼槍穿刺＋破空尖錐（趙雲/馬超/張飛/呂布/張遼/姜維）
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const reach = lay.cell * (0.55 + p * 0.52);
        ctx.translate(x2, y2); ctx.rotate(ang);
        ctx.lineCap = "round";
        for (let k = -1; k <= 1; k++) {
          const offY = k * 7;
          ctx.strokeStyle = k === 0 ? "#ffffff" : "#cfdbe6";
          ctx.lineWidth = (k === 0 ? 4.5 : 2.5) * alpha;
          ctx.beginPath(); ctx.moveTo(-reach, offY); ctx.lineTo(lay.cell * 0.26, offY * 0.35); ctx.stroke();
        }
        // 屬性槍尖氣錐
        ctx.fillStyle = v.color;
        ctx.beginPath();
        ctx.moveTo(lay.cell * 0.34, 0);
        ctx.lineTo(-lay.cell * 0.08, -7 * alpha);
        ctx.lineTo(-lay.cell * 0.08, 7 * alpha);
        ctx.closePath(); ctx.fill();
      } else if (v.kind === "melee_smash") {
        // 純近戰重錘／鐵鞭／巨盾砸地：硬派碎石放射裂紋＋實體揚塵震波（許褚/典韋/曹仁/黃蓋）
        const rad = lay.cell * (0.28 + p * 0.56);
        ctx.strokeStyle = "rgba(20, 16, 12, 0.85)"; ctx.lineWidth = 4 * alpha;
        ctx.beginPath(); ctx.ellipse(x2, y2 + 6, rad * 1.15, rad * 0.48, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "#e6d8c3"; ctx.lineWidth = 2.4 * alpha;
        ctx.beginPath(); ctx.ellipse(x2, y2 + 5, rad * 0.88, rad * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI * 2 * k) / 6 + (v.seed || 0);
          ctx.strokeStyle = k % 2 === 0 ? v.color : "#3a2d22";
          ctx.lineWidth = 2.6 * alpha;
          ctx.beginPath();
          ctx.moveTo(x2 + Math.cos(a) * rad * 0.25, y2 + 5 + Math.sin(a) * rad * 0.12);
          ctx.lineTo(x2 + Math.cos(a) * rad * 1.05, y2 + 5 + Math.sin(a) * rad * 0.45);
          ctx.stroke();
        }
      } else if (v.kind === "magic_wind") {
        // 法師風暴氣旋（貂蟬等風法）
        const rad = lay.cell * (0.24 + p * 0.62);
        ctx.strokeStyle = v.color; ctx.lineWidth = 3.2 * alpha;
        for (let ring = 0; ring < 3; ring++) {
          const yOff = -ring * 7 - p * 8;
          ctx.beginPath();
          ctx.ellipse(x2, y2 + 4 + yOff, rad * (0.55 + ring * 0.22), rad * 0.26, p * 4 + ring, 0, Math.PI * 1.55);
          ctx.stroke();
        }
      } else if (v.kind === "magic_ice") {
        // 法師冰錐破土（司馬懿/郭嘉/大喬）
        const hSp = lay.cell * (0.45 + p * 0.38);
        for (let k = -1; k <= 1; k++) {
          const bx = x2 + k * 9;
          ctx.fillStyle = k === 0 ? "#b8f7ff" : "#56d8ff";
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(bx, y2 - hSp + Math.abs(k) * 8);
          ctx.lineTo(bx + 6, y2 + 6);
          ctx.lineTo(bx - 6, y2 + 6);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      } else if (v.kind === "lightning") {
        // 落點貼地電環
        ctx.strokeStyle = v.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x2, y2 + 6, lay.cell * (0.2 + p * 0.45), lay.cell * (0.1 + p * 0.2), 0, 0, Math.PI * 2); ctx.stroke();
        // 主幹＋分岔電鏈
        ctx.strokeStyle = v.color; ctx.lineWidth = 4.2 * alpha + 1;
        ctx.beginPath(); ctx.moveTo(x1, y1);
        for (let s = 1; s < 5; s++) {
          const t = s / 5;
          ctx.lineTo(x1 + (x2 - x1) * t + Math.sin(v.seed * s * 13) * 11, y1 + (y2 - y1) * t + Math.cos(v.seed * s * 17) * 11);
        }
        ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.6; ctx.stroke();
      } else if (v.kind === "arrow") {
        // 遠距拋物線光箭（越遠越亮！）
        const curX = x1 + (x2 - x1) * p, curY = y1 + (y2 - y1) * p - Math.sin(p * Math.PI) * 16;
        const prevX = x1 + (x2 - x1) * Math.max(0, p - 0.25), prevY = y1 + (y2 - y1) * Math.max(0, p - 0.25) - Math.sin(Math.max(0, p - 0.25) * Math.PI) * 16;
        ctx.strokeStyle = v.color; ctx.lineWidth = 3.2; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(prevX, prevY); ctx.lineTo(curX, curY); ctx.stroke();
        ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(curX, curY, 3, 0, Math.PI * 2); ctx.fill();
      } else if (v.kind === "fire" || v.kind === "earth" || v.kind === "ice" || v.kind === "combo") {
        // 3D 貼地透視衝擊波 ＋ 立體上升光柱球
        const rad = lay.cell * (0.24 + p * 0.68);
        ctx.strokeStyle = v.color; ctx.lineWidth = 3 * alpha;
        ctx.beginPath(); ctx.ellipse(x2, y2 + 6, rad * 1.15, rad * 0.52, 0, 0, Math.PI * 2); ctx.stroke();
        const rg = ctx.createRadialGradient(x2, y2 - p * 8, 2, x2, y2 - p * 4, rad * 0.85);
        rg.addColorStop(0, "rgba(255,255,255,0.9)"); rg.addColorStop(0.42, v.color); rg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(x2, y2 - p * 4, rad * 0.85, 0, Math.PI * 2); ctx.fill();
        if (v.ico) {
          ctx.font = `${Math.round(14 + p * 6)}px sans-serif`; ctx.textAlign = "center";
          ctx.fillText(v.ico, x2, y2 - 10 - p * 14);
        }
      } else if (v.kind === "shatter") {
        for (let k = 0; k < 10; k++) {
          const a = (Math.PI * 2 * k) / 10 + v.seed;
          const dist = lay.cell * (0.18 + p * 0.78);
          const px = x2 + Math.cos(a) * dist, py = y2 + Math.sin(a) * dist - Math.sin(p * Math.PI) * 8;
          ctx.fillStyle = k % 2 === 0 ? "#8ef6ff" : "#ffffff";
          ctx.beginPath(); ctx.moveTo(px, py - 4.5); ctx.lineTo(px + 4.5, py); ctx.lineTo(px, py + 4.5); ctx.lineTo(px - 4.5, py); ctx.closePath(); ctx.fill();
        }
      } else if (v.kind === "toss") {
        // 後勤犬拋便當／金幣到高台拋物線動畫！
        const cx = x1 + (x2 - x1) * p, cy = y1 + (y2 - y1) * p - Math.sin(p * Math.PI) * 26;
        ctx.font = "14px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(v.ico || "🍱", cx, cy);
      } else if (v.kind === "levelup") {
        const colW = lay.cell * (0.55 - p * 0.25);
        const lg = ctx.createLinearGradient(x2, y2 + lay.cell * 0.4, x2, y2 - lay.cell * 1.1);
        lg.addColorStop(0, "rgba(255, 224, 110, 0.75)");
        lg.addColorStop(0.5, "rgba(255, 244, 185, 0.45)");
        lg.addColorStop(1, "rgba(255, 224, 110, 0)");
        ctx.fillStyle = lg;
        ctx.fillRect(x2 - colW / 2, y2 - lay.cell * 1.1, colW, lay.cell * 1.5);
        ctx.strokeStyle = "#ffe680"; ctx.lineWidth = 2.4 * alpha;
        ctx.beginPath(); ctx.ellipse(x2, y2 + lay.cell * 0.28, lay.cell * (0.28 + p * 0.55), lay.cell * (0.14 + p * 0.25), 0, 0, Math.PI * 2); ctx.stroke();
      } else if (v.kind === "drum_wave") {
        // v0.7.0 擊鼓震陣：雙層金色戰鼓音波震盪環！
        const maxR = lay.cell * (v.radius || 3.2);
        const rr = maxR * (0.15 + p * 0.85);
        ctx.strokeStyle = `rgba(255, 224, 96, ${alpha * 0.95})`; ctx.lineWidth = (6 - p * 3.5);
        ctx.beginPath(); ctx.arc(x2, y2, rr, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = `rgba(255, 146, 56, ${alpha * 0.72})`; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(x2, y2, rr * 0.74, 0, Math.PI * 2); ctx.stroke();
      } else if (v.kind === "cleave_arc") {
        // v0.7.0 群攻第4擊「橫掃旋風」大範圍金碧刀弧
        const rr = lay.cell * (0.45 + p * 0.95);
        ctx.strokeStyle = v.color || "#6ef2b4"; ctx.lineWidth = 6 * alpha; ctx.lineCap = "round";
        ctx.beginPath(); ctx.arc(x2, y2, rr, -Math.PI * 0.8 + p * 2.2, Math.PI * 0.65 + p * 2.2); ctx.stroke();
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.2 * alpha;
        ctx.beginPath(); ctx.arc(x2, y2, rr * 0.88, -Math.PI * 0.6 + p * 2.2, Math.PI * 0.45 + p * 2.2); ctx.stroke();
      } else if (v.kind === "frost_shatter") {
        // v0.7.0 冰元素 4 層「碎冰爆裂」
        const rr = lay.cell * (0.25 + p * 0.85);
        ctx.strokeStyle = "#88f4ff"; ctx.lineWidth = 3.6 * alpha;
        ctx.beginPath(); ctx.arc(x2, y2, rr, 0, Math.PI * 2); ctx.stroke();
        for (let k = 0; k < 8; k++) {
          const a = (Math.PI * 2 * k) / 8 + (v.seed || 0);
          const px = x2 + Math.cos(a) * rr, py = y2 + Math.sin(a) * rr;
          ctx.fillStyle = k % 2 ? "#ffffff" : "#62e6ff";
          ctx.beginPath(); ctx.moveTo(px, py - 5); ctx.lineTo(px + 4, py); ctx.lineTo(px, py + 5); ctx.lineTo(px - 4, py); ctx.closePath(); ctx.fill();
        }
      } else if (v.kind === "execute_slash") {
        // v0.7.0 破甲「殘血斬殺」緋紅交叉斬
        const rSz = lay.cell * (0.38 + p * 0.25);
        ctx.strokeStyle = "#ff3b5c"; ctx.lineWidth = 4.2 * alpha; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(x2 - rSz, y2 - rSz); ctx.lineTo(x2 + rSz, y2 + rSz); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x2 + rSz, y2 - rSz); ctx.lineTo(x2 - rSz, y2 + rSz); ctx.stroke();
        ctx.strokeStyle = "#fff5d6"; ctx.lineWidth = 1.6 * alpha;
        ctx.beginPath(); ctx.moveTo(x2 - rSz * 0.8, y2 - rSz * 0.8); ctx.lineTo(x2 + rSz * 0.8, y2 + rSz * 0.8); ctx.stroke();
      } else if (v.kind === "demonBurst") {
        const rr = lay.cell * (0.3 + p * 1.15);
        ctx.strokeStyle = "#ff2e63"; ctx.lineWidth = 5 * alpha;
        ctx.beginPath(); ctx.arc(x2, y2, rr, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "#1a040c"; ctx.lineWidth = 2.5 * alpha;
        ctx.beginPath(); ctx.arc(x2, y2, rr * 0.78, 0, Math.PI * 2); ctx.stroke();
      } else if (v.kind === "spark") {
        const px = x2 + v.vx * p * lay.cell, py = y2 + v.vy * p * lay.cell - Math.sin(p * Math.PI) * 6;
        ctx.fillStyle = v.color;
        ctx.beginPath(); ctx.arc(px, py, Math.max(1.5, 3.4 * alpha), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // 10. 戰鬥跳字
    for (const f of board.fxTexts) {
      const fx = lay.ox + (f.cx + 0.5) * lay.cell + f.ox, fy = lay.oy + (f.cy + 0.5) * lay.cell + f.oy;
      ctx.save();
      ctx.globalAlpha = f.life > 0.45 ? 1 : Math.max(0, f.life / 0.45);
      if (f.isCrit) {
        const popScale = f.life > 0.45 ? 1.26 : 1.04;
        drawRoCritBurst(ctx, fx, fy - 4, f.isStrong ? 17 : 14, popScale);
        ctx.font = f.isStrong ? "900 15.5px sans-serif" : "900 14.5px sans-serif"; ctx.textAlign = "center";
        ctx.strokeStyle = "#240502"; ctx.lineWidth = 3.6; ctx.strokeText(f.text, fx, fy + 1);
        ctx.fillStyle = f.isStrong ? f.color : "#fff9d6"; ctx.fillText(f.text, fx, fy + 1);
      } else if (f.isStrong) {
        // 打對屬性(1.5×剋制)：專屬高飽和霓虹屬性色＋厚黑描邊＋放大跳字！
        ctx.font = "900 14.5px sans-serif"; ctx.textAlign = "center";
        ctx.strokeStyle = "#100a06"; ctx.lineWidth = 3.4; ctx.strokeText(f.text, fx, fy);
        ctx.fillStyle = f.color; ctx.fillText(f.text, fx, fy);
      } else {
        ctx.font = f.big ? "900 13px sans-serif" : (f.isWeak ? "700 9.5px sans-serif" : "800 11.5px sans-serif");
        ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(0,0,0,0.9)"; ctx.lineWidth = 2.6; ctx.strokeText(f.text, fx, fy);
        ctx.fillStyle = f.color; ctx.fillText(f.text, fx, fy);
      }
      ctx.restore();
    }

    // 動態環境天氣粒子（雪原飄雪 / 赤壁火星 / 長坂秋楓 / 竹林葉片 / 魔域紫霧）
    if (biomeCfg && biomeCfg.weather && !(opts && opts.powerSaver)) {
      const wType = biomeCfg.weather;
      const pCount = 10;
      ctx.save();
      for (let i = 0; i < pCount; i++) {
        const seed = i * 73.17;
        const speed = wType === "ember" ? -18 : (wType === "snow" ? 16 : 22);
        const px = ((seed * 19 + timeSec * (wType === "snow" ? 10 : 18) * (i % 2 ? 1 : -0.6)) % lay.cw + lay.cw) % lay.cw;
        const py = ((seed * 31 + timeSec * speed) % lay.ch + lay.ch) % lay.ch;
        if (wType === "snow") {
          ctx.fillStyle = "rgba(235, 248, 255, 0.55)";
          ctx.beginPath(); ctx.arc(px, py, 1.8 + (i % 2), 0, Math.PI * 2); ctx.fill();
        } else if (wType === "ember") {
          ctx.fillStyle = "rgba(255, 138, 64, 0.62)";
          ctx.beginPath(); ctx.arc(px, py, 1.8, 0, Math.PI * 2); ctx.fill();
        } else if (wType === "maple") {
          ctx.fillStyle = "rgba(218, 72, 48, 0.52)";
          ctx.beginPath(); ctx.ellipse(px, py, 3.2, 1.8, timeSec + i, 0, Math.PI * 2); ctx.fill();
        } else if (wType === "miasma") {
          ctx.fillStyle = "rgba(182, 92, 240, 0.28)";
          ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = "rgba(130, 215, 152, 0.42)";
          ctx.beginPath(); ctx.ellipse(px, py, 3.5, 1.5, timeSec * 1.2 + i, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.restore();
    return lay;
  }

  function resetCamera() {
    if (window.SHIN_BATTLE_3D && window.SHIN_BATTLE_3D.resetCamera) window.SHIN_BATTLE_3D.resetCamera();
  }
  function wasDragged() {
    return !!(window.SHIN_BATTLE_3D && window.SHIN_BATTLE_3D.wasDragged && window.SHIN_BATTLE_3D.wasDragged());
  }

  return { renderBoard, computeLayout, getImg, resetCamera, wasDragged };
})();
