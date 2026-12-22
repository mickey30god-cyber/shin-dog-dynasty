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

  // RO 仙境傳說經典多尖角漫畫爆炸暴擊底框！
  function drawRoCritBurst(ctx, x, y, radius, scale) {
    const spikes = 10;
    const outerR = radius * scale;
    const innerR = outerR * 0.56;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = (i % 2 === 0) ? outerR : innerR;
      const ang = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(ang) * r * 1.28;
      const py = Math.sin(ang) * r * 0.88;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, outerR * 1.2);
    g.addColorStop(0, "#fff8b8");
    g.addColorStop(0.55, "#ffae24");
    g.addColorStop(1, "#e62e1e");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "#5c0b05";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // 六角流光水藍能量護盾罩
  function drawHexShield(ctx, x, y, rad, timeSec, ratio, hitPulse) {
    ctx.save();
    ctx.translate(x, y);
    const r = rad * (1.28 + (hitPulse > 0 ? 0.14 * hitPulse : 0));
    const g = ctx.createRadialGradient(0, 0, rad * 0.4, 0, 0, r);
    g.addColorStop(0, "rgba(80, 225, 255, 0.04)");
    g.addColorStop(0.75, `rgba(76, 224, 255, ${0.24 + ratio * 0.18})`);
    g.addColorStop(1, "rgba(175, 250, 255, 0.85)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();

    // 旋轉六角晶格框
    ctx.rotate(timeSec * 0.8);
    ctx.strokeStyle = hitPulse > 0 ? "#ffffff" : "rgba(130, 245, 255, 0.88)";
    ctx.lineWidth = hitPulse > 0 ? 2.4 : 1.5;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    // 內環弧光
    ctx.rotate(-timeSec * 1.8);
    ctx.strokeStyle = "rgba(220, 255, 255, 0.72)";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0, Math.PI * 0.75); ctx.stroke();
    ctx.restore();
  }

  function computeLayout(canvas, cols, rows, powerSaver) {
    const maxDpr = powerSaver ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(220, Math.floor(rect.width));
    const ch = Math.max(160, Math.floor(rect.height));
    if (canvas.width !== Math.floor(cw * maxDpr) || canvas.height !== Math.floor(ch * maxDpr)) {
      canvas.width = Math.floor(cw * maxDpr);
      canvas.height = Math.floor(ch * maxDpr);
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
      const sr = Math.max(0.1, Math.min(1, shield / Math.max(1, maxShield || shield)));
      ctx.fillStyle = "#6ef0ff";
      ctx.fillRect(x, y - 3, w * sr, 2.5);
    }
  }

  function renderBoard(canvas, board, stage, timeSec, opts) {
    const D = window.SHIN_DATA;
    const lay = computeLayout(canvas, stage.cols, stage.rows, opts && opts.powerSaver);
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(lay.dpr, lay.dpr);

    // 1. 無邊框自然延展青石地景（直接吃滿整個螢幕）
    const bgG = ctx.createRadialGradient(lay.cw * 0.5, lay.ch * 0.45, 30, lay.cw * 0.5, lay.ch * 0.5, Math.max(lay.cw, lay.ch) * 0.8);
    bgG.addColorStop(0, opts && opts.isPvpEnemy ? "#2b1c1c" : "#223427");
    bgG.addColorStop(1, opts && opts.isPvpEnemy ? "#130b0b" : "#101913");
    ctx.fillStyle = bgG;
    ctx.fillRect(0, 0, lay.cw, lay.ch);

    ctx.strokeStyle = "rgba(180, 230, 195, 0.045)";
    ctx.lineWidth = 1;
    const startX = lay.ox % lay.cell, startY = lay.oy % lay.cell;
    for (let x = startX; x < lay.cw; x += lay.cell) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, lay.ch); ctx.stroke(); }
    for (let y = startY; y < lay.ch; y += lay.cell) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(lay.cw, y); ctx.stroke(); }

    const pathSet = new Set(stage.path.map(([c, r]) => `${c},${r}`));
    const depth = Math.max(4, Math.round(lay.cell * 0.13));

    // 2. 2.5D 立體格子
    for (let r = 0; r < stage.rows; r++) {
      for (let c = 0; c < stage.cols; c++) {
        const x = lay.ox + c * lay.cell, y = lay.oy + r * lay.cell, s = lay.cell;
        const isPath = pathSet.has(`${c},${r}`);
        const isSel = opts && opts.selCell && opts.selCell.c === c && opts.selCell.r === r;

        if (isPath) {
          ctx.fillStyle = (r + c) % 2 === 0 ? "#24211c" : "#2a2620";
          ctx.fillRect(x, y, s, s);
          if (!pathSet.has(`${c},${r - 1}`)) {
            const sh = ctx.createLinearGradient(x, y, x, y + depth + 4);
            sh.addColorStop(0, "rgba(0,0,0,0.62)"); sh.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = sh; ctx.fillRect(x, y, s, depth + 4);
          }
          ctx.strokeStyle = "rgba(255, 232, 185, 0.08)";
          ctx.strokeRect(x + 1.5, y + 1.5, s - 3, s - 3);
        } else {
          const pad = 1.5, bx = x + pad, by = y + pad, bw = s - pad * 2, bh = s - pad * 2;
          rrect(ctx, bx, by + 2, bw, bh, 5);
          ctx.fillStyle = "#121f17"; ctx.fill();

          const topY = by - Math.round(depth * 0.42);
          rrect(ctx, bx, topY, bw, bh - Math.round(depth * 0.28), 5);
          const tg = ctx.createLinearGradient(bx, topY, bx, topY + bh);
          if (isSel) { tg.addColorStop(0, "#68854f"); tg.addColorStop(1, "#39522e"); }
          else if ((r + c) % 2 === 0) { tg.addColorStop(0, "#3a5744"); tg.addColorStop(1, "#253b2d"); }
          else { tg.addColorStop(0, "#42614d"); tg.addColorStop(1, "#2c4435"); }
          ctx.fillStyle = tg; ctx.fill();
          ctx.strokeStyle = isSel ? "#ffe57f" : "rgba(186, 240, 202, 0.24)";
          ctx.lineWidth = isSel ? 2 : 1; ctx.stroke();

          if (!opts.isPartner && !board.units.some(u => !u.isSupport && u.c === c && u.r === r)) {
            ctx.fillStyle = isSel ? "rgba(255,229,127,0.78)" : "rgba(215,248,224,0.16)";
            ctx.beginPath(); ctx.arc(bx + bw / 2, topY + (bh - depth * 0.28) / 2, Math.max(2, s * 0.075), 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }

    // 3. 流動行軍虛線
    ctx.save();
    ctx.strokeStyle = "rgba(234, 185, 85, 0.25)";
    ctx.lineWidth = Math.max(2, lay.cell * 0.055);
    ctx.setLineDash([6, 8]); ctx.lineDashOffset = -timeSec * 22;
    ctx.beginPath();
    stage.path.forEach(([c, r], idx) => {
      const px = lay.ox + (c + 0.5) * lay.cell, py = lay.oy + (r + 0.5) * lay.cell;
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke(); ctx.restore();

    // 4. 敵門 & 帥門光陣
    const [sc0, sr0] = stage.path[0], [scE, srE] = stage.path[stage.path.length - 1];
    const gx0 = lay.ox + (sc0 + 0.5) * lay.cell, gy0 = lay.oy + (sr0 + 0.5) * lay.cell;
    const gxE = lay.ox + (scE + 0.5) * lay.cell, gyE = lay.oy + (srE + 0.5) * lay.cell;
    ctx.fillStyle = "rgba(205, 52, 42, 0.34)";
    ctx.beginPath(); ctx.arc(gx0, gy0, lay.cell * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffe6b3"; ctx.font = `900 ${Math.max(9, Math.round(lay.cell * 0.22))}px sans-serif`;
    ctx.textAlign = "center"; ctx.fillText("敵門", gx0, gy0 + 4);
    const pulse = 0.86 + Math.sin(timeSec * 3.5) * 0.14;
    ctx.strokeStyle = `rgba(98, 245, 174, ${0.6 * pulse})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(gxE, gyE, lay.cell * 0.4 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#b8ffdc"; ctx.fillText("帥門", gxE, gyE + 4);

    // 5. 選取武將高亮攻擊範圍格
    if (opts && opts.selUnit && !opts.selUnit.isSupport) {
      const su = opts.selUnit, sh = D.heroes.find(x => x.id === su.heroId);
      if (sh) {
        for (let r = 0; r < stage.rows; r++) {
          for (let c = 0; c < stage.cols; c++) {
            if (Math.hypot(c - su.c, r - su.r) <= sh.range + 0.25) {
              ctx.fillStyle = "rgba(255, 224, 102, 0.16)";
              ctx.fillRect(lay.ox + c * lay.cell + 2, lay.oy + r * lay.cell + 2, lay.cell - 4, lay.cell - 4);
            }
          }
        }
      }
    }

    // 6. 路面犬兵與後勤犬（有蓋護國兵營或帥帳輔助才會出現）
    for (const u of board.units) {
      const s = u.soldier;
      if (!s || !s.active) continue;
      const pIdx = Math.max(0, Math.min(stage.path.length - 1, s.pathIdx));
      const i0 = Math.floor(pIdx), i1 = Math.min(stage.path.length - 1, i0 + 1), f = pIdx - i0;
      const cx = (stage.path[i0][0] * (1 - f) + stage.path[i1][0] * f + 0.5) * lay.cell + lay.ox;
      const cy = (stage.path[i0][1] * (1 - f) + stage.path[i1][1] * f + 0.5) * lay.cell + lay.oy;
      const rad = lay.cell * 0.24;
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.beginPath(); ctx.ellipse(cx, cy + rad * 0.85, rad * 0.9, rad * 0.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = u.isSupport ? "#f0c243" : (s.returning ? "#8b98a8" : "#3a8bd4");
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fff4d2"; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = u.isSupport ? "#1f1505" : "#fff";
      ctx.font = `900 ${Math.max(8, Math.round(lay.cell * 0.19))}px sans-serif`; ctx.textAlign = "center";
      ctx.fillText(s.returning ? "下班" : (u.isSupport ? "後勤" : "兵"), cx, cy + 3);
    }

    // 7. 敵軍（帶統一屬性標誌＋六角水藍護盾特效＋3D殘影血條）
    for (const e of board.enemies) {
      const pIdx = Math.max(0, Math.min(stage.path.length - 1, e.pathIdx));
      const i0 = Math.floor(pIdx), i1 = Math.min(stage.path.length - 1, i0 + 1), f = pIdx - i0;
      const ex = (stage.path[i0][0] * (1 - f) + stage.path[i1][0] * f + 0.5) * lay.cell + lay.ox;
      const ey = (stage.path[i0][1] * (1 - f) + stage.path[i1][1] * f + 0.5) * lay.cell + lay.oy;
      const bob = Math.abs(Math.sin(timeSec * 7 + e.id)) * (e.flying ? 5 : 2.5);
      const rad = lay.cell * (e.isBoss ? 0.36 : (e.isElite ? 0.30 : 0.24));
      const sx = e.hitShake > 0 ? (Math.random() - 0.5) * 4.5 : 0;
      const elDef = D.ELEMENTS[e.elem] || D.ELEMENTS.earth;

      ctx.fillStyle = "rgba(0,0,0,0.48)";
      ctx.beginPath(); ctx.ellipse(ex, ey + rad * 0.85, rad * 0.9, rad * 0.38, 0, 0, Math.PI * 2); ctx.fill();

      const eg = ctx.createRadialGradient(ex - rad * 0.3, ey - bob - rad * 0.3, 2, ex, ey - bob, rad);
      if (e.isBoss) { eg.addColorStop(0, "#ff6859"); eg.addColorStop(1, "#6b1111"); }
      else if (e.isPvpSent) { eg.addColorStop(0, "#d46bff"); eg.addColorStop(1, "#4b136e"); }
      else { eg.addColorStop(0, elDef.color); eg.addColorStop(1, "#2a201a"); }
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.arc(ex + sx, ey - bob, rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = e.hitFlash > 0 ? "#ffffff" : "rgba(255,240,210,0.55)";
      ctx.lineWidth = e.hitFlash > 0 ? 2.4 : 1.3; ctx.stroke();

      // 統一屬性小徽章在怪物本體中央
      ctx.font = `${Math.max(10, Math.round(lay.cell * 0.24))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(e.isBoss ? "👹" : (e.flying ? "🦇" : elDef.ico), ex + sx, ey - bob + 4);

      // 優化六角水藍護盾罩
      if (e.shield > 0) {
        drawHexShield(ctx, ex + sx, ey - bob, rad, timeSec, e.shield / Math.max(1, e.maxShield), e.shieldHit || 0);
      }

      drawHpBar3D(ctx, ex - rad * 1.15, ey - rad - 11, rad * 2.3, e.hp, e.maxHp, e.ghostHp, 0, e.shield, e.maxShield);
    }

    // 8. 高台犬武將（帶統一元素徽章＋等級＋魔化黑紅光焰）
    for (const u of board.units) {
      if (u.isSupport) continue;
      const h = D.heroes.find(x => x.id === u.heroId);
      if (!h) continue;
      const elDef = D.ELEMENTS[h.elem] || D.ELEMENTS.wind;
      const ux = lay.ox + (u.c + 0.5) * lay.cell;
      const uy = lay.oy + (u.r + 0.5) * lay.cell - Math.round(depth * 0.32);
      const rad = lay.cell * 0.35;
      const recoil = u.atkAnim > 0 ? Math.sin(u.atkAnim * Math.PI * 5) * 3.5 : 0;

      if (u.demon) {
        const dp = 1 + Math.sin(timeSec * 9) * 0.08;
        ctx.fillStyle = "rgba(235, 42, 82, 0.32)";
        ctx.beginPath(); ctx.arc(ux, uy, rad * 1.26 * dp, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.beginPath(); ctx.ellipse(ux, uy + rad * 0.78, rad * 0.88, rad * 0.36, 0, 0, Math.PI * 2); ctx.fill();

      const img = getImg(u.demon ? h.imgDemon : h.imgBattle);
      if (img) {
        ctx.drawImage(img, ux - rad * 1.18, uy - rad * 1.32 - recoil, rad * 2.36, rad * 2.36);
      } else {
        const cg = ctx.createRadialGradient(ux - rad * 0.3, uy - rad * 0.3 - recoil, 2, ux, uy - recoil, rad);
        cg.addColorStop(0, u.demon ? "#ff4c6d" : h.color); cg.addColorStop(1, u.demon ? "#3b0a18" : "#15201b");
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(ux, uy - recoil, rad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = u.demon ? "#ff829b" : elDef.color; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#fff9eb"; ctx.font = `900 ${Math.max(9, Math.round(lay.cell * 0.23))}px sans-serif`; ctx.textAlign = "center";
        ctx.fillText(h.name, ux, uy + 3.5 - recoil);
      }
      // 右上角統一元素小圓標
      ctx.font = `${Math.max(9, Math.round(lay.cell * 0.2))}px sans-serif`; ctx.textAlign = "center";
      ctx.fillText(elDef.ico, ux + rad * 0.78, uy - rad * 0.62);

      // 底部等級牌 ＋ 魔氣充能條（滿 100 閃紅金光提示可點開 14 秒魔化爆發！）
      ctx.fillStyle = "rgba(14, 12, 10, 0.9)";
      rrect(ctx, ux - rad, uy + rad * 0.40, rad * 2, 12, 5); ctx.fill();
      ctx.fillStyle = u.demon ? "#ff9fb2" : ((u.rage || 0) >= 100 ? "#ffdf70" : "#ffe699");
      ctx.font = "900 9px sans-serif"; ctx.textAlign = "center";
      ctx.fillText((u.demon ? "🩸" : ((u.rage || 0) >= 100 ? "⚡" : "")) + "Lv." + (u.lv || 1), ux, uy + rad * 0.40 + 9.2);
      const rPct = u.demon ? Math.max(0, (u.demonTimer || 0) / 14) : Math.min(1, (u.rage || 0) / 100);
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.fillRect(ux - rad * 0.85, uy + rad * 0.40 + 13, rad * 1.7, 3);
      ctx.fillStyle = u.demon ? "#ff3b6b" : (rPct >= 1 ? "#ffe066" : "#b56bff");
      ctx.fillRect(ux - rad * 0.85, uy + rad * 0.40 + 13, rad * 1.7 * rPct, 3);
    }

    // 9. 華麗手遊級攻擊特效（刀弧、雷電鏈、火環、冰爆、岩震、破盾藍晶粒子）
    for (const v of board.vfx) {
      const p = 1 - Math.max(0, v.life / v.maxLife);
      const alpha = Math.max(0, 1 - p);
      const x1 = lay.ox + (v.c1 + 0.5) * lay.cell, y1 = lay.oy + (v.r1 + 0.5) * lay.cell;
      const x2 = lay.ox + (v.c2 + 0.5) * lay.cell, y2 = lay.oy + (v.r2 + 0.5) * lay.cell;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (v.kind === "slash") {
        // 風系青龍／鬼神半月刀弧
        const ang = Math.atan2(y2 - y1, x2 - x1);
        ctx.translate(x2, y2); ctx.rotate(ang);
        ctx.strokeStyle = v.color; ctx.lineWidth = 5 * alpha + 1.5; ctx.lineCap = "round";
        ctx.beginPath(); ctx.arc(-lay.cell * 0.2, 0, lay.cell * (0.42 + p * 0.22), -0.95, 0.95); ctx.stroke();
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2 * alpha;
        ctx.beginPath(); ctx.arc(-lay.cell * 0.16, 0, lay.cell * (0.38 + p * 0.2), -0.8, 0.8); ctx.stroke();
      } else if (v.kind === "lightning") {
        // 雷系鋸齒電弧鏈＋落雷高光
        ctx.strokeStyle = v.color; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(x1, y1);
        for (let s = 1; s < 5; s++) {
          const t = s / 5;
          const jx = (Math.sin(v.seed * s * 13) * 10), jy = (Math.cos(v.seed * s * 17) * 10);
          ctx.lineTo(x1 + (x2 - x1) * t + jx, y1 + (y2 - y1) * t + jy);
        }
        ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4; ctx.stroke();
      } else if (v.kind === "fire" || v.kind === "earth" || v.kind === "ice") {
        // 火浪爆環 / 冰晶星芒 / 岩震衝擊圈
        const rad = lay.cell * (0.22 + p * 0.62);
        const rg = ctx.createRadialGradient(x2, y2, 2, x2, y2, rad);
        rg.addColorStop(0, "rgba(255,255,255,0.85)");
        rg.addColorStop(0.45, v.color);
        rg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(x2, y2, rad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = v.color; ctx.lineWidth = 2.5 * alpha;
        ctx.beginPath(); ctx.arc(x2, y2, rad, 0, Math.PI * 2); ctx.stroke();
      } else if (v.kind === "shatter") {
        // 破盾藍晶碎裂粒子飛散！
        for (let k = 0; k < 8; k++) {
          const a = (Math.PI * 2 * k) / 8 + v.seed;
          const dist = lay.cell * (0.15 + p * 0.72);
          const px = x2 + Math.cos(a) * dist, py = y2 + Math.sin(a) * dist;
          ctx.fillStyle = k % 2 === 0 ? "#8ef6ff" : "#ffffff";
          ctx.beginPath(); ctx.moveTo(px, py - 4); ctx.lineTo(px + 4, py); ctx.lineTo(px, py + 4); ctx.lineTo(px - 4, py); ctx.closePath(); ctx.fill();
        }
      } else if (v.kind === "spark") {
        // 命中火花粒子
        const px = x2 + v.vx * p * lay.cell, py = y2 + v.vy * p * lay.cell;
        ctx.fillStyle = v.color;
        ctx.beginPath(); ctx.arc(px, py, Math.max(1.5, 3.2 * alpha), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // 10. 戰鬥跳字（RO 經典爆炸暴擊框 + 剋制大字 + 被剋灰小字 + 補血翠綠上浮）
    for (const f of board.fxTexts) {
      const fx = lay.ox + (f.cx + 0.5) * lay.cell + f.ox;
      const fy = lay.oy + (f.cy + 0.5) * lay.cell + f.oy;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 2.2));
      if (f.isCrit) {
        const popScale = f.life > 0.45 ? 1.2 : 1.0;
        drawRoCritBurst(ctx, fx, fy - 4, 15, popScale);
        ctx.font = "900 14.5px sans-serif";
        ctx.textAlign = "center";
        ctx.strokeStyle = "#3a0602"; ctx.lineWidth = 3.2;
        ctx.strokeText(f.text, fx, fy + 1);
        ctx.fillStyle = "#fff9d6";
        ctx.fillText(f.text, fx, fy + 1);
      } else {
        ctx.font = f.big ? "900 13.5px sans-serif" : (f.isWeak ? "700 10px sans-serif" : "800 11.5px sans-serif");
        ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(0,0,0,0.88)"; ctx.lineWidth = 2.6;
        ctx.strokeText(f.text, fx, fy);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, fx, fy);
      }
      ctx.restore();
    }

    ctx.restore();
    return lay;
  }

  return { renderBoard, computeLayout, getImg };
})();
