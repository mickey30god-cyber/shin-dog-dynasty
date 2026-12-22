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

  // 無外框滿版自適應：依裝置比例把棋盤撐到極致（兼顧上方浮動膠囊不遮到敵門）
  function computeLayout(canvas, cols, rows, powerSaver) {
    const maxDpr = powerSaver ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(220, Math.floor(rect.width));
    const ch = Math.max(160, Math.floor(rect.height));
    if (canvas.width !== Math.floor(cw * maxDpr) || canvas.height !== Math.floor(ch * maxDpr)) {
      canvas.width = Math.floor(cw * maxDpr);
      canvas.height = Math.floor(ch * maxDpr);
    }
    const padX = 2, padTop = 28, padBot = 6;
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
    ctx.fillStyle = "rgba(8, 7, 6, 0.88)";
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    if (gRatio > ratio) { ctx.fillStyle = "#ff9d3b"; ctx.fillRect(x, y, w * gRatio, h); }
    ctx.fillStyle = healFlash > 0 ? "#52ffab" : "#e8453c";
    ctx.fillRect(x, y, w * ratio, h);
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillRect(x, y, w * ratio, 1.4);
    if (shield > 0) {
      const sr = Math.max(0.12, Math.min(1, shield / Math.max(1, maxShield || shield)));
      ctx.strokeStyle = "#6ef0ff"; ctx.lineWidth = 1.6;
      ctx.strokeRect(x - 1.5, y - 1.5, w * sr + 3, h + 3);
    }
  }

  function renderBoard(canvas, board, stage, timeSec, opts) {
    const D = window.SHIN_DATA;
    const lay = computeLayout(canvas, stage.cols, stage.rows, opts && opts.powerSaver);
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(lay.dpr, lay.dpr);

    // 1. 無邊框自然延展水墨青石地景（左右多餘區自動無縫延伸草坡竹影，絕不出現死板黑框！）
    const bgG = ctx.createRadialGradient(lay.cw * 0.5, lay.ch * 0.45, 30, lay.cw * 0.5, lay.ch * 0.5, Math.max(lay.cw, lay.ch) * 0.78);
    bgG.addColorStop(0, opts && opts.isPvpEnemy ? "#2b1c1c" : "#223427");
    bgG.addColorStop(1, opts && opts.isPvpEnemy ? "#140c0c" : "#111a14");
    ctx.fillStyle = bgG;
    ctx.fillRect(0, 0, lay.cw, lay.ch);

    // 外圍淡雅無縫格紋延展至螢幕邊緣
    ctx.strokeStyle = "rgba(180, 230, 195, 0.045)";
    ctx.lineWidth = 1;
    const startX = lay.ox % lay.cell, startY = lay.oy % lay.cell;
    for (let x = startX; x < lay.cw; x += lay.cell) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, lay.ch); ctx.stroke(); }
    for (let y = startY; y < lay.ch; y += lay.cell) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(lay.cw, y); ctx.stroke(); }

    const pathSet = new Set(stage.path.map(([c, r]) => `${c},${r}`));
    const depth = Math.max(4, Math.round(lay.cell * 0.13));

    // 2. 逐列繪製 2.5D 立體格子（下凹石道 vs 隆起翡翠高台）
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
          const pad = 1.5;
          const bx = x + pad, by = y + pad, bw = s - pad * 2, bh = s - pad * 2;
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
            ctx.fillStyle = isSel ? "rgba(255,229,127,0.75)" : "rgba(215,248,224,0.16)";
            ctx.beginPath(); ctx.arc(bx + bw / 2, topY + (bh - depth * 0.28) / 2, Math.max(2, s * 0.075), 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }

    // 3. 流動行軍虛線
    ctx.save();
    ctx.strokeStyle = "rgba(234, 185, 85, 0.26)";
    ctx.lineWidth = Math.max(2, lay.cell * 0.055);
    ctx.setLineDash([6, 8]); ctx.lineDashOffset = -timeSec * 24;
    ctx.beginPath();
    stage.path.forEach(([c, r], idx) => {
      const px = lay.ox + (c + 0.5) * lay.cell, py = lay.oy + (r + 0.5) * lay.cell;
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();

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

    // 5. 選取武將時高亮攻擊格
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

    // 6. 路面犬兵與後勤犬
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

    // 7. 敵軍
    for (const e of board.enemies) {
      const pIdx = Math.max(0, Math.min(stage.path.length - 1, e.pathIdx));
      const i0 = Math.floor(pIdx), i1 = Math.min(stage.path.length - 1, i0 + 1), f = pIdx - i0;
      const ex = (stage.path[i0][0] * (1 - f) + stage.path[i1][0] * f + 0.5) * lay.cell + lay.ox;
      const ey = (stage.path[i0][1] * (1 - f) + stage.path[i1][1] * f + 0.5) * lay.cell + lay.oy;
      const bob = Math.abs(Math.sin(timeSec * 8 + e.id)) * 2.5;
      const rad = lay.cell * (e.isBoss ? 0.35 : 0.24);
      const sx = e.hitShake > 0 ? (Math.random() - 0.5) * 4 : 0;

      ctx.fillStyle = "rgba(0,0,0,0.48)";
      ctx.beginPath(); ctx.ellipse(ex, ey + rad * 0.8, rad * 0.9, rad * 0.38, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = e.isBoss ? "#c9312a" : (e.isPvpSent ? "#9c3bd4" : (e.shield > 0 ? "#2e96c4" : "#8c6142"));
      ctx.beginPath(); ctx.arc(ex + sx, ey - bob, rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = e.hitFlash > 0 ? "#fff" : "rgba(255,240,210,0.5)"; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = `900 ${Math.max(8, Math.round(lay.cell * 0.2))}px sans-serif`; ctx.textAlign = "center";
      ctx.fillText(e.isBoss ? "王" : (e.isPvpSent ? "魔" : (e.shield > 0 ? "盾" : "鼠")), ex + sx, ey - bob + 3.5);
      drawHpBar3D(ctx, ex - rad * 1.15, ey - rad - 9, rad * 2.3, e.hp, e.maxHp, e.ghostHp, 0, e.shield, e.maxShield);
    }

    // 8. 高台犬武將
    for (const u of board.units) {
      if (u.isSupport) continue;
      const h = D.heroes.find(x => x.id === u.heroId);
      if (!h) continue;
      const ux = lay.ox + (u.c + 0.5) * lay.cell;
      const uy = lay.oy + (u.r + 0.5) * lay.cell - Math.round(depth * 0.32);
      const rad = lay.cell * 0.35;
      const recoil = u.atkAnim > 0 ? Math.sin(u.atkAnim * Math.PI * 5) * 3.5 : 0;

      if (u.demon) {
        ctx.fillStyle = "rgba(235, 42, 82, 0.28)";
        ctx.beginPath(); ctx.arc(ux, uy, rad * 1.24, 0, Math.PI * 2); ctx.fill();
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
        ctx.strokeStyle = u.demon ? "#ff829b" : "#ffe082"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#fff9eb"; ctx.font = `900 ${Math.max(9, Math.round(lay.cell * 0.23))}px sans-serif`; ctx.textAlign = "center";
        ctx.fillText(h.name, ux, uy + 3.5 - recoil);
      }
      ctx.fillStyle = "rgba(14, 12, 10, 0.88)";
      rrect(ctx, ux - rad, uy + rad * 0.44, rad * 2, 12, 5); ctx.fill();
      ctx.fillStyle = u.demon ? "#ff9fb2" : "#ffe699";
      ctx.font = "900 9px sans-serif"; ctx.textAlign = "center";
      ctx.fillText((u.demon ? "🩸" : "") + "Lv." + (u.lv || 1), ux, uy + rad * 0.44 + 9.2);
    }

    // 9. 刀光與跳字
    for (const b of board.beams) {
      ctx.save(); ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      ctx.strokeStyle = b.color; ctx.lineWidth = b.width || 2.5; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(lay.ox + (b.c1 + 0.5) * lay.cell, lay.oy + (b.r1 + 0.5) * lay.cell);
      ctx.lineTo(lay.ox + (b.c2 + 0.5) * lay.cell, lay.oy + (b.r2 + 0.5) * lay.cell);
      ctx.stroke(); ctx.restore();
    }
    for (const f of board.fxTexts) {
      const fx = lay.ox + (f.cx + 0.5) * lay.cell + f.ox, fy = lay.oy + (f.cy + 0.5) * lay.cell + f.oy;
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 2));
      ctx.font = f.big ? "900 14px sans-serif" : "800 10.5px sans-serif"; ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(0,0,0,0.85)"; ctx.lineWidth = 2.8; ctx.strokeText(f.text, fx, fy);
      ctx.fillStyle = f.color; ctx.fillText(f.text, fx, fy); ctx.restore();
    }

    ctx.restore();
    return lay;
  }

  return { renderBoard, computeLayout, getImg };
})();
